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
  for(const process of impacted){
    process.lostPairs=process.before-process.after
    process.lossPercent=process.before?Math.round(100*process.lostPairs/process.before):null
  }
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

// Scores describe review urgency. Historical observations survive previews.
function reviewPriority(model,p,cut=[]){
  const events=traceRisk(model.frames,p.id)
  const history=events.slice(events.map(e=>e.kind).lastIndexOf('Gap')+1)
  const keys=p.actual.filter(k=>!cut.includes(k))
  const extra=keys.filter(k=>!p.expected.includes(k))
  const absent=p.expected.filter(k=>!keys.includes(k))
  const signals=[]
  function flag(points,reason,control){signals.push({points,reason,control})}
  if(p.status==='Unknown'||events.at(-1)?.kind==='Gap'||!history.length){
    flag(null,'Directory evidence missing','Refresh the import and confirm the identity mapping.')
    return {score:null,signals}
  }
  if(p.status!=='Disabled')flag(45,'Lab login enabled','Verify the account state with the identity owner.')
  if(p.state==='Exited'&&keys.length)flag(40,'Access after exit','Reconcile HR exit time with group removal records.')
  const conflicts=model.pairs.filter(pair=>pair.every(k=>keys.includes(k)))
  if(conflicts.length)flag(35,'Conflicting duties','Separate '+conflicts.map(x=>x.join(' and ')).join(', ')+'. Verify independent coverage.')
  if(extra.some(k=>k.endsWith('-admin')))flag(30,'Unexpected administrator','Confirm privileged access approval and expiry.')
  if(absent.length)flag(25,'Required duties missing','Verify the role and coverage for '+absent.join(', ')+'.')
  if(history.some(e=>e.kind==='Returned'))flag(20,'Access returned','Compare the removal ticket with subsequent directory changes.')
  if(keys.some(k=>!Object.hasOwn(model.apps,k)))flag(20,'Unmapped access','Identify the application owner and confirm the permission scope.')
  if(extra.length)flag(15,'Outside role','Confirm the exception with the owner of '+extra.join(', ')+'.')
  if(p.unmanaged?.length||p.absent?.length)flag(10,'Group mismatch','Check department and role assignments.')
  if(history.filter(e=>['Added','Removed','Returned'].includes(e.kind)).length>=4)
    flag(10,'Repeated changes','Review the sequence of at least four permission changes since the last gap.')
  if(history.some(e=>e.kind==='Added'&&!p.expected.includes(e.key)))flag(5,'New out-of-role grant','Check the request and its approval date.')
  return {score:signals.reduce((sum,s)=>sum+s.points,0),signals}
}

function reviewQueue(model){
  return model.people.map(p=>({p,...reviewPriority(model,p)}))
    .sort((a,b)=>Number(b.score===null)-Number(a.score===null)||b.score-a.score||a.p.id.localeCompare(b.p.id))
}

function riskView(root,model){
  const safe=value=>String(value).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
  const {people,apps,frames}=model
  const names=new Map(people.map(p=>[p.id,p.name]))
  const list=reviewQueue(model)
  const flagged=list.filter(x=>x.score!==0)
  const badge=n=>n===null?'Unknown':n+' pts'
  const row=({p,score,signals})=>'<button class="rq-row" data-review="'+safe(p.id)+'"><b>'+safe(p.name)+'</b><span>'+safe(signals.map(x=>x.reason).join(' · '))+'</span><strong>'+badge(score)+'</strong></button>'
  root.innerHTML=`<div class="risk">
   <div class="rk-top"><div><b>Identity risk</b><small>${safe(model.source)}</small></div>
   <label>Identity <select id="rk-person">${list.map(({p,score})=>'<option value="'+safe(p.id)+'">'+safe(p.name+' · '+p.id+' · '+badge(score))+'</option>').join('')}</select></label>
   <button id="rk-save">Export evidence</button></div>
   <section class="rq-list"><div><b>Review queue</b> · ${flagged.length} of ${list.length} identities need review</div>
    <small>Missing evidence comes first. Higher points indicate more urgent review.</small>
    ${flagged.slice(0,3).map(row).join('')}
    ${flagged.length>3?'<details><summary>Show '+(flagged.length-3)+' more</summary>'+flagged.slice(3).map(row).join('')+'</details>':''}
   </section>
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
    const current=reviewPriority(model,p),preview=reviewPriority(model,p,cut)
    root.querySelectorAll('[data-review]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.review===p.id)))
    const item=(left,right)=>'<div class="rk-row"><span>'+safe(left)+'</span><b>'+safe(right)+'</b></div>'
    const tile=(value,label)=>'<div><strong>'+safe(value)+'</strong><small>'+safe(label)+'</small></div>'
    root.querySelector('#rk-report').innerHTML=`
      ${!model.fresh||(model.validUntil&&Date.now()>model.validUntil)?'<div class="rk-banner">Stale or incomplete directory. Refresh before relying on this ranking.</div>':''}
      <div class="rq-score"><div><small>Review priority · current → preview</small><strong>${badge(current.score)} → ${badge(preview.score)}</strong></div>
       <div><b>${safe(p.name)}</b><p>${safe(preview.signals[0]?.control||'No remaining priority signals. Check coverage and evidence below.')}</p>
       <details><summary>How the score changes</summary><small>Each rule counts once. These are policy weights, not breach probabilities. Historical signals persist after a simulated removal. Coverage is checked separately.</small>
       ${[...new Set([...current.signals,...preview.signals].map(s=>s.reason))].map(reason=>{
         const from=current.signals.find(x=>x.reason===reason),to=preview.signals.find(x=>x.reason===reason)
         return item(reason,badge(from?from.points:0)+' → '+badge(to?to.points:0))+'<small>'+safe((to||from).control)+'</small>'
       }).join('')||'<small>No scored signals.</small>'}</details></div></div>
      <div class="rk-stats">${tile(held.length,'Mapped apps')}${tile(extra.length,'Outside role')}${tile(returns.length,'Returns observed')}${tile(lost.length,'Required duties lost')}</div>
      ${returns.length?'<div class="rk-banner"><b>Access returned</b> · '+safe(returns.map(e=>e.key).join(', '))+'<br>These permissions appeared, disappeared and then appeared again. Check the source of the change before repeating the removal.</div>':''}
      <div class="rk-layout">
       <div class="rk-box"><h2>${safe(p.name)}</h2><small>${safe(p.title+' · '+p.state+' · Login '+p.status)}</small>
        <h3>Current permissions</h3>${p.actual.map(k=>item(k,(cut.includes(k)?'Remove':'Keep')+(extra.includes(k)?' · Excess':' · Required'))).join('')||'<p>No observed assignments.</p>'}
        <h3>Applications and owners</h3>${held.map(app=>item(app,[...new Set(p.actual.filter(k=>apps[k]?.[0]===app).map(k=>names.get(apps[k][1])||'Unassigned'))].join(', '))).join('')||'<p>No mapped applications.</p>'}
       </div>
       <div class="rk-box"><h2>Decision preview</h2><small>Possible two-person teams · before → after</small>
       ${impacted.map(x=>item(x.pair.join(' / '),x.before+' → '+x.after+(x.lossPercent===null?' · No baseline teams':' · '+x.lossPercent+'% fewer pairs'))).join('')||'<p>No paired duties in scope.</p>'}
       <div class="rk-result ${blockers.length?'rk-warn':''}"><b>${blockers.length?'Review before action':'No modeled conflict remains'}</b>
        ${blockers.map(x=>'<p>'+safe(x)+'</p>').join('')||'<p>Confirm with the owner before making any change.</p>'}</div>
       </div>
      </div>
      <div class="rk-box"><h2>Observed changes</h2><small>${frames.length} directory states · Times show when changes were observed. The actor and cause are unknown.</small>
      ${events.map(x=>'<div class="rk-event"><time>'+safe(x.stamp)+'</time><b class="'+(x.kind==='Returned'?'rk-return':'')+'">'+safe(x.kind)+'</b><span>'+safe(x.key)+'</span></div>').join('')}
      ${report.related.filter(r=>r.priorApproval).map(r=>'<p>Earlier removal approval #'+safe(r.priorApproval)+' for this identity preceded the observation of '+safe(r.key)+'. Confirm the scope and execution in the ticket.</p>').join('')}
      ${frames.length<2?'<p>Waiting for another distinct snapshot. A single state cannot show a return.</p>':''}</div>`
    root.querySelector('#rk-save').onclick=()=>{
      const data={source:model.source,scope:'Simulation only. Direct assignments and modeled staffing.',snapshot:model.snapshot,person:p,priority:{version:'0.9',current,preview},report:assessRisk(model,p.id,choice)}
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
      a.download='AccessPilot-risk-'+p.id+'.json'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
  }
  root.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>{
    select.value=b.dataset.review
    choice='role'
    refresh()
    root.querySelector('.rk-choices').scrollIntoView({block:'start'})
  })
  select.onchange=()=>{choice='role';refresh()}
  root.querySelectorAll('[data-rk]').forEach(b=>b.onclick=()=>{choice=b.dataset.rk;refresh()})
  refresh()
}

export {traceRisk,assessRisk,riskView,reviewQueue,reviewPriority}
