// Snapshots are ordered oldest first. Never treat missing observations as revocations.
function traceRisk(frames, id) {
  const seen = new Set(), removed = new Set(), events = []
  let last = null
  for (const frame of frames) {
    const row = frame.rows.find(r=>r[0] === id)
    if (!row || row[2] === 'Unknown') {
      last = null
      seen.clear()
      removed.clear()
      events.push({stamp:frame.stamp,kind:'Gap',key:'No directory record'})
      continue
    }
    const keys = new Set(row[1].split(', ').filter(x=>x.startsWith('ZB-App-')).map(x=>x.slice(7)))
    const event=(kind,key)=>events.push({stamp:frame.stamp,kind,key})
    if (last) {
      for (const key of seen) if (!keys.has(key)) {
        removed.add(key)
        event('Removed',key)
      }
      for (const key of keys) if (!seen.has(key)) {
        event(removed.has(key)?'Returned':'Added',key)
        removed.delete(key)
      }
      if(last!==row[2]) event('Login state',last+' → '+row[2])
    } else event('Baseline',keys.size+' permissions · '+row[2])
    last = row[2]
    seen.clear()
    for(const key of keys) seen.add(key)
  }
  return events
}

function assessRisk(model,id,choice='role'){
  const {people,pairs,apps,frames}=model, person=people.find(p=>p.id===id)
  if(!person || !['role','all','keep'].includes(choice))throw Error('Invalid selection')
  const events=traceRisk(frames,id)
  const returns=events.filter(e=>e.kind==='Returned')
  const extra=person.actual.filter(k=>!person.expected.includes(k))
  const cut=choice==='all'?person.actual:choice==='role'?extra:[]
  const lost=cut.filter(k=>person.expected.includes(k))
  const impacted=pairs.filter(pair=>pair.some(k=>person.actual.includes(k))).map(pair=>{
    const count=(removed)=>{
      const [a,b]=pair.map(key=>people.filter(p=>['Employed','Transferred'].includes(p.state)&&
        p.status!=='Unknown'&&p.actual.includes(key)&&!(p.id===id&&removed.includes(key))))
      return a.reduce((n,maker)=>n+b.filter(checker=>maker.id!==checker.id).length,0)
    }
    return {pair,before:count([]),after:count(cut),conflict:pair.every(k=>person.actual.includes(k)&&!cut.includes(k))}
  })
  const unknown=people.filter(p=>p.status==='Unknown').length
  const held=[...new Set(person.actual.map(k=>apps[k]?.[0]).filter(Boolean))]
  const reviews=(model.records||[]).filter(r=>r.person===id)
  const related=events.filter(e=>e.kind==='Returned').map(e=>{
    const at=Date.parse(e.stamp)
    const prior=reviews.find(r=>r.verdict==='Approve removal' && Date.parse(r.stamp)<at)
    return {...e,priorApproval:prior?.id||null}
  })
  const blockers=[]
  if (!model.fresh || (model.validUntil && Date.now()>model.validUntil)) blockers.push('Refresh the directory before deciding.')
  if (unknown) blockers.push('Missing directory records make coverage uncertain.')
  if (person.status!=='Unknown' && person.status!=='Disabled') blockers.push('Unexpected active lab login. Verify the account with its owner.')
  if (person.actual.some(k=>!Object.hasOwn(apps,k))) blockers.push('Identify the owner of unmapped permissions.')
  if (lost.length) blockers.push('Required access would be lost.')
  if (impacted.some(x=>x.conflict)) blockers.push('Conflicting duties would remain.')
  if (impacted.some(x=>!x.after)) blockers.push('No independent pair available for at least one process.')
  if (extra.some(k=>!cut.includes(k))) blockers.push('Permissions outside the role would remain.')
  if (person.expected.some(k=>!person.actual.includes(k))) blockers.push('Some required access is already missing.')
  if (returns.length) blockers.push('Check the change log for the source of restored access.')
  return {id,choice,events,returns,related,extra,cut,lost,impacted,held,blockers,unknown}
}

function riskView(root,model){
  const safe=value=>String(value).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
  const {people,apps,frames}=model
  const names=new Map(people.map(p=>[p.id,p.name]))
  const list=people.map(p=>({p,recent:traceRisk(frames,p.id).some(x=>x.kind==='Returned')}))
    .sort((a,b)=>Number(b.recent)-Number(a.recent)||Number(b.p.extra.length>0)-Number(a.p.extra.length>0))
  root.innerHTML=`<div class="risk">
   <div class="rk-top"><div><b>Identity risk</b><small>${safe(model.source)}</small></div>
   <label>Identity <select id="rk-person">${list.map(({p,recent})=>'<option value="'+safe(p.id)+'">'+safe(p.name+' · '+p.id+(recent?' · Returned access':''))+'</option>').join('')}</select></label>
   <button id="rk-save">Export evidence</button></div>
   <div class="rk-choices" role="group" aria-label="Preview a change"><button data-rk="keep">Keep current access</button><button data-rk="role">Remove only excess</button><button data-rk="all">Remove all app access</button></div>
   <div id="rk-report" aria-live="polite"></div>
   <p class="rk-note">Read-only model · Direct groups indicate assignments. They cannot prove a transaction occurred or establish effective access. Team counts use employed and transferred staff, including disabled lab identities. Each pair requires two different people.</p>
  </div>`
  const select=root.querySelector('#rk-person')
  let choice='role'
  function refresh(){
    const p=people.find(r=>r.id===select.value)
    const report=assessRisk(model,p.id,choice)
    const {held,events,extra,cut,lost,impacted,blockers,returns}=report
    root.querySelectorAll('[data-rk]').forEach(b=>b.setAttribute('aria-pressed',String(choice===b.dataset.rk)))
    const item=(left,right)=>'<div class="rk-row"><span>'+safe(left)+'</span><b>'+safe(right)+'</b></div>'
    const tile=(value,label)=>'<div><strong>'+safe(value)+'</strong><small>'+safe(label)+'</small></div>'
    root.querySelector('#rk-report').innerHTML=`
      <div class="rk-stats">${tile(held.length,'Mapped apps')}${tile(extra.length,'Outside role')}${tile(returns.length,'Returns observed')}${tile(lost.length,'Required duties lost')}</div>
      ${returns.length?'<div class="rk-banner"><b>Access returned</b> · '+safe(returns.map(e=>e.key).join(', '))+'<br>These permissions appeared, disappeared and then appeared again. Check the source of the change before repeating the removal.</div>':''}
      <div class="rk-layout">
       <div class="rk-box"><h2>${safe(p.name)}</h2><small>${safe(p.title+' · '+p.state+' · Login '+p.status)}</small>
        <h3>Current permissions</h3>${p.actual.map(k=>item(k,(cut.includes(k)?'Remove':'Keep')+(extra.includes(k)?' · Excess':' · Required'))).join('')||'<p>No observed assignments.</p>'}
        <h3>Applications and owners</h3>${held.map(app=>item(app,[...new Set(p.actual.filter(k=>apps[k]?.[0]===app).map(k=>names.get(apps[k][1])||'Unassigned'))].join(', '))).join('')||'<p>No mapped applications.</p>'}
       </div>
       <div class="rk-box"><h2>Decision preview</h2><small>Possible two-person teams · before → after</small>
       ${impacted.map(x=>item(x.pair.join(' / '),x.before+' → '+x.after)).join('')||'<p>No paired duties in scope.</p>'}
       <div class="rk-result ${blockers.length?'rk-warn':''}"><b>${blockers.length?'Review before action':'No modeled conflict remains'}</b>
        ${blockers.map(x=>'<p>'+safe(x)+'</p>').join('')||'<p>Confirm with the owner before making any change.</p>'}</div>
       </div>
      </div>
      <div class="rk-box"><h2>Observed changes</h2><small>${frames.length} directory states · Times show when changes were observed. The actor and cause are unknown.</small>
      ${events.map(x=>'<div class="rk-event"><time>'+safe(x.stamp)+'</time><b class="'+(x.kind==='Returned'?'rk-return':'')+'">'+safe(x.kind)+'</b><span>'+safe(x.key)+'</span></div>').join('')}
      ${report.related.filter(r=>r.priorApproval).map(r=>'<p>Earlier removal approval #'+safe(r.priorApproval)+' for this identity preceded the observation of '+safe(r.key)+'. Confirm the scope and execution in the ticket.</p>').join('')}
      ${frames.length<2?'<p>Waiting for another distinct snapshot. A single state cannot show a return.</p>':''}</div>`
    root.querySelector('#rk-save').onclick=()=>{
      const data={source:model.source,scope:'Simulation only. Direct assignments and modeled staffing.',snapshot:model.snapshot,person:p,report:assessRisk(model,p.id,choice)}
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
      a.download='AccessPilot-risk-'+p.id+'.json'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
  }
  select.onchange=refresh
  root.querySelectorAll('[data-rk]').forEach(b=>b.onclick=()=>{choice=b.dataset.rk;refresh()})
  refresh()
}

export {traceRisk,assessRisk,riskView}
