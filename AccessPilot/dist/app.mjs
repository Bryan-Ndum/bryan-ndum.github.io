import {demoIGA,attach} from './iga.mjs'
import {investigate} from './investigate.mjs'
import {example,analyze,compare,search as lookup} from './impact.mjs'
import icons from './icons.mjs'
import {verify,sample} from "./verify.mjs"
import {findings,inputs,people,groups,apps,paths,orders,plans,run,controls,report,cases,rules,ask,issues} from './core.mjs'
const $=s=>document.querySelector(s),dlg=$('dialog'),S=!!$('meta[name=server]')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const ic=k=>k?`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`:''
const a=(url,s,k='',cl='')=>`<a href="#${url}" class="${cl}">${ic(k)}${s}</a>`
const b=(act,s,k='',cl='')=>`<button data-do="${act}" class="${cl}">${ic(k)}${s}</button>`
const pill=(s,c='')=>`<span class="pill ${c}">${esc(s)}</span>`
const head=(h,d,actions='')=>`<header><div><h1>${h}</h1><p>${d}</p></div><div class="row">${actions}</div></header>`
const card=(h,body,action='')=>`<section><header><h2>${h}</h2>${action}</header>${body}</section>`
const pad=s=>'<div class="pad">'+s+'</div>'
const line=(x,y)=>`<div class="line"><span>${x}</span><b>${y}</b></div>`
const table=(headers,rows)=>`<div class="scroll"><table><thead><tr>${headers.map(s=>'<th>'+s+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="6">No matching records</td></tr>'}</tbody></table></div>`
const select=(id,list,value)=>`<select id="${id}" aria-label="${id}">${list.map(v=>`<option ${v===value?'selected':''}>${esc(v)}</option>`).join('')}</select>`
const who=p=>`<span class="who"><span class="avatar c${p.i%4}">${p.kind==='Human'?p.name.split(' ').map(x=>x[0]).join(''):ic(p.kind==='Agent'?'Bot':'Database')}</span><span>${p.name}<small>${p.id}</small></span></span>`
const nav=[['home','Overview','LayoutDashboard'],['cases','Investigations','Inbox'],['people','Identities','Fingerprint'],['agents','AI agents','Bot'],['impact','Change impact','Layers'],['sim','Simulator','Workflow'],['contracts','Access contracts','FileText'],['verify','Handovers','ShieldCheck'],['tests','Regression tests','FlaskConical'],['monitor','Review history','FileClock'],['risk','Identity risk','ShieldAlert'],['twin','Identity twin','Layers'],['resilience','Resilience planner','ShieldCheck'],['sources','Data sources','Database'],['log','Review log','FileClock']]
let state={trail:[],suite:[],statuses:{}},user='Demo Analyst',role='analyst',version=0,sources=[],ai=false
let route,p,t,m=0,seq=0,step,reply,filter='All',q='',page=0,days=14,phase='Open'
const statuses=['Open','Investigating','Reviewed'],key='AccessPilot-public-v1'
const status=v=>state.statuses[v.id]||'Open',active=()=>cases.filter(v=>status(v)!=='Reviewed')
const caseOf=x=>cases.find(v=>v.p===x),transfers=cases.filter(v=>v.code==='restore')
const toast=s=>{$('output').textContent=s;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('output').textContent='',3300)}
const modal=(h,v)=>{dlg.innerHTML=`<header><h2>${h}</h2>${b('close','Close','X')}</header>`+pad(v);if(!dlg.open)dlg.showModal()}
function exportData(data){let l=document.createElement('a');l.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));l.download='AccessPilot-'+route+'.json';l.click();setTimeout(()=>URL.revokeObjectURL(l.href),5000)}
async function api(path,body){
 const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Lab':'AccessPilot'},body:body?JSON.stringify(body):undefined})
 if(r.status===401){clearInterval(timer);ledger=[];current=example();origin='Synthetic';uploaded=null;dlg.close();$('#app').innerHTML='<form class="login" id="login"><h1>AccessPilot AI</h1><p>Private lab sign-in</p><input required name="username" placeholder="Username"><input required name="password" type="password" placeholder="Password"><button class="primary">Sign in</button></form>';throw Error('Sign in to continue')}
 if(!r.ok)throw Error(r.status===422?'Check the evidence format and preserve all prior records for this ticket.':r.status===409?'Another reviewer saved a change. Reload to continue.':'Request failed. Check lab settings.')
 return r.json()
}
async function init(){
 if(S)({state,user,role,version,sources,ai}=await api('workspace'))
 else try{state=JSON.parse(localStorage.getItem(key))||state}catch{toast('Storage unavailable')}
 navigate()
}
async function save(action,ref,value=''){
 if(role==='viewer')return
 if(S)({state,version}=await api('change',{action,ref,value,version}))
 else{
 const next=structuredClone(state)
 if(action==='review')next.statuses[ref]=value
 if(action==='save')next.suite.push({ref,m:+value})
 if(action==='remove')next.suite=next.suite.filter(s=>s.ref!==ref||s.m!==+value)
 next.trail.unshift({action,ref,value,actor:user,time:new Date().toISOString()})
 localStorage.setItem(key,JSON.stringify(next));state=next
 }
 render();toast('Recorded in review log')
}
function caseList(list){
 return table(['Case','Identity','Finding','Severity','Status',''],list.map(v=>[a('profile/'+v.p.i,v.id),a('profile/'+v.p.i,who(v.p),'','dark'),rules[v.code][0],pill(rules[v.code][1],rules[v.code][1]==='Critical'?'red':'gold'),pill(status(v),status(v)==='Reviewed'?'teal':''),a('profile/'+v.p.i,'View','ChevronRight','view')]))
}
const events=people.flatMap(x=>x.events)
function chart(){
 const data=Array.from({length:days},(_,i)=>({day:19-days+i,Use:0,Review:0}))
 for(const e of events)if(e.time.startsWith('2026-12')&&['Use','Review'].includes(e.op)){let row=data[+e.time.slice(8,10)-19+days];if(row)row[e.op]++}
 const x=i=>44+i*575/(days-1),max=Math.ceil(Math.max(...data.map(d=>d.Use))/100)*100,y=n=>196-178*n/max
 const path=k=>data.map((d,i)=>i?`C${(x(i-1)+x(i))/2} ${y(data[i-1][k])} ${(x(i-1)+x(i))/2} ${y(d[k])} ${x(i)} ${y(d[k])}`:`M44 ${y(d[k])}`).join(' ')
 return card('Access activity',`<div class="legend"><i></i>Application use <i style="background:#12a593"></i>Reviews</div><svg class="chart" viewBox="0 0 645 234" role="img" aria-label="Daily usage and reviews"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#4368ff" stop-opacity=".25"/><stop offset="1" stop-color="#4368ff" stop-opacity="0"/></linearGradient></defs>
 ${plans.slice(0,5).map(n=>`<path d="M44 ${y(n*max/4)}H620" stroke="#dfe6ef" stroke-dasharray="4 4"/><text x="33" y="${y(n*max/4)+5}" text-anchor="end">${n*max/4}</text>`).join('')}
 <path d="${path('Use')} L619 196 H44Z" fill="url(#wash)"/><path d="${path('Use')}" stroke="#3862fb" stroke-width="3" fill="none"/><path d="${path('Review')}" stroke="#12a593" stroke-width="3" fill="none"/>
 ${data.map((d,i)=>`<circle cx="${x(i)}" cy="${y(d.Use)}" r="4" fill="#3862fb"><title>Dec ${d.day} · ${d.Use} uses · ${d.Review} reviews</title></circle>${i%(days/7)?'':`<text x="${x(i)}" y="224" text-anchor="middle">Dec ${d.day}</text>`}`).join('')}</svg>`,b('range','Last '+days+' days','CalendarDays','mini'))
}
function home(){
 const open=active(),n=open.length,crit=open.filter(v=>rules[v.code][1]==='Critical')
 let sum=0
 const data=Object.keys(rules).filter(k=>k!=='retained').map((k,i)=>({k,c:['#375ef5','#86a2ff','#10a89c','#f8ac4a','#ae83ef','#ee6985'][i],count:open.filter(v=>v.code===k).length}))
 const colors=data.map(v=>v.c+' '+sum+'% '+(sum+=100*v.count/(n||1))+'%')
 const donut=card('Open findings',`<div class="donut"><div class="ring" style="background:${n?'conic-gradient('+colors+')':'#eee'}"><div><strong>${n}</strong><small>Cases</small></div></div><div>${data.map(v=>a('cases/'+v.k,`<i style="background:${v.c}"></i>${rules[v.k][0]}<b>${v.count}</b>`,'','segment')).join('')}</div></div>`,a('contracts','Controls'))
 return head('Identity overview','Northstar Bank · Dec 18, 2026 at 12:00 UTC',a('twin','Identity twin','Layers','button')+a('risk','Identity risk','ShieldAlert','button')+a('impact','Change impact','Layers','button')+a('sim','Run simulation','Workflow','button primary'))+
 '<div class="metrics">'+[['Identities','1,625','1,500 human · 125 non-human','Fingerprint','people'],['Applications',50,'200 security groups','Layers','sources'],['Critical cases',crit.length,n+' open findings','ShieldAlert','cases/Critical'],['AI agents',25,'5 expired mandates','Bot','agents']].map(([label,v,d,k,u],i)=>a(u,`<div class="row"><em class="c${i}">${ic(k)}</em>${label}</div><strong>${v}</strong><small>${d}</small>`,'','metric')).join('')+'</div><div class="charts">'+chart()+donut+'</div>'+
 card('Priority investigations',caseList([...new Set([...crit,...open])].slice(0,5)),a('cases','View all cases'))
}
function rows(){
 const is=route==='cases',list=(is?cases:people).filter(v=>{
 const x=is?v.p:v
 if(route==='agents'&&x.kind!=='Agent')return false
 if(is&&phase!=='Any status'&&!(phase==='Open'?status(v)!=='Reviewed':phase===status(v)))return false
 if(filter!=='All'&&!(is?rules[v.code].slice(0,2).includes(filter):x.kind===filter))return false
 return [x.id,x.name,x.dept,caseOf(x)?.id,is?rules[v.code][0]:''].join(' ').toLowerCase().includes(q.toLowerCase())
 })
 const slice=list.slice(page*12,page*12+12)
 return (is?caseList(slice):table(['Identity','Type','Department','Permissions','Contract'],slice.map(x=>[a('profile/'+x.i,who(x),'','dark'),x.kind,x.dept,paths(x).length,issues(x)?pill(rules[issues(x)][0],'gold'):pill('Clear','teal')])))+`<footer>${list.length} matches · Page ${page+1}<div class="row">${page?b('prev','Previous'):''}${list.length>page*12+12?b('next','Next'):''}</div></footer>`
}
function directory(){
 const is=route==='cases'
 return head(is?'Investigations':route==='agents'?'AI agents':'Identity directory','Select a record to trace access and examine evidence.',b('export','Export','Download'))+
 `<section><header><input type="search" placeholder="Search names, cases, departments…" aria-label="Search" id="query" value="${esc(q)}">${route==='agents'?'':select('filter',['All',...(is?['Critical','High',...Object.values(rules).map(r=>r[0])]:['Human','Service','Agent'])],filter)}${is?select('phase',[...statuses,'Any status'],phase):''}</header><div id="rows">${rows()}</div></section>`
}
function graph(){
 const e=p.events[step],r=paths(p,step)
 return `<p>${e.time} UTC · ${e.src} · ${e.op} · ${e.detail}</p>${line('Effective permissions',r.length)}<div class="tree">${who(p)}<div>${r.map(v=>b('grant:'+v.at(-1),v.map(g=>groups[g]).join(' → '),'KeyRound',v.at(-1)<50?'warn':'')).join('')||'No grants'}</div></div>`
}
function answer(){
 const x=reply||ask(p,'root cause')
 return `<p class="answer">${esc(x.answer)}</p><small>${esc(x.topic)} · Recent evidence</small><div class="row">${x.refs.map(e=>b('step:'+p.events.indexOf(e),e.ref,'','mini')).join('')}</div>`
}
function profile(){
 const r=rules[issues(p)],other=t?cases.filter(v=>v.code===t.code&&v!==t):[]
 return head(t?r[0]:p.name,(t?t.id+' · ':'')+p.name+' · '+p.dept,b('export','Evidence','Download')+(t?.code==='restore'?a('verify/'+p.i,'Verify handover','ShieldCheck','button')+a('sim/'+p.i,'Simulate fixes','Workflow','button primary'):''))+
 `<section><header>${who(p)}${p.kind}${r?pill(r[1],'gold'):pill('Clear','teal')}${t&&role!=='viewer'?select('decision',statuses,status(t))+b('note','Review note','Plus'):''}</header></section><div class="two"><div class="stack">`+
 card('Identity replay',pad(`<input id="step" aria-label="History" type="range" max="${p.events.length-1}" value="${step}"><div id="graph">${graph()}</div>`),b('history','Event history','History','mini'))+
 card('Access contract',pad(findings(p).map(k=>line('Finding',rules[k][0])).join('')+line('Expected',r?r[2]:'Approved baseline')+line('Sponsor',p.owner?people[p.owner].name:p.kind==='Human'?p.dept:'Unassigned')+line('Last use',p.events.filter(e=>e.op==='Use').at(-1)?.detail||'Unknown')+(r?'<p>'+r[4]+'</p>':'')))+
 '</div><div class="stack">'+card('Case intelligence',pad(`<div id="answer">${answer()}</div><div class="row">${['Cause','Impact','Peers','Fix','Timeline','Dependency'].map(s=>b('ask:'+s,s,'','mini')).join('')}</div><form id="ask" class="row"><input required maxlength="180" placeholder="Ask about this identity…" name="query"><button>Ask</button></form><small>Local intent model · Synthetic evidence only</small>${ai&&t?b('model','Summarize with OpenAI','Sparkles'):''}`),ic('Sparkles'))+
 (other.length?card('Related cases',pad(other.map(v=>line(a('profile/'+v.p.i,v.p.name),v.id)).join(''))):'')+'</div></div>'
}
const bits=[4,2,1]
function result(){
 const r=report(p,m),affected=transfers.filter(v=>report(v.p,m).safe<120)
 return `<div class="pair"><div>Final access correct<strong>${r.final} / 120</strong></div><div>All requirements met<strong>${r.safe} / 120</strong></div></div>`+
 line('Restored access',r.restored)+line('Invalid agent approvals',r.paid)+line('Failed reconciliations',r.failed)+
 `<p class="answer">${affected.length} of 12 transfers still at risk. ${affected.map(v=>a('sim/'+v.p.i,v.p.name)).join(' · ')}</p><label>Replay order <span id="number">${seq+1}</span> / 120<input id="order" type="range" max="119" value="${seq}"></label><div id="trace">${trace()}</div>`
}
function trace(){return run(orders[seq],m,p).log.map((msg,i)=>line(i+1,msg)).join('')}
function sim(){
 if(!inputs(p))return head('Transfer simulator','Insufficient evidence. Check the transfer, removal, regrant, queue and dependency records.')
 return head('Transfer simulator','Finance to Operations · Five events in every possible order',b('export','Export','Download')+b('best','Find smallest fix','Sparkles','primary'))+
 `<section><header>${select('scenario',transfers.map(v=>v.p.name+' · '+v.id),p.name+' · '+t.id)}${a('profile/'+p.i,'View investigation')}</header></section><div class="two">`+
 card('Simulation results','<div id="results" class="pad">'+result()+'</div>')+
 '<div class="stack">'+card('Remediation plan',pad(controls.map((c,i)=>`<label class="switch"><input type="checkbox" data-bit="${bits[i]}" ${m&bits[i]?'checked':''}>${c}</label>`).join('')+`<div class="row">${role==='viewer'?'':b('save','Save regression','FlaskConical','primary')}${b('reset','Reset')}</div>`))+
 card('Model assumptions',pad(line('Queued approval',inputs(p).pending?'Yes':'No')+line('Job uses employee access',inputs(p).personal?'Yes':'No')+'<p>An older roster can restore access before the current update arrives. A queued task can run before its delegation expires. The job needs a read grant. Counts describe event orders, not probabilities.</p>'))+'</div></div>'
}
const suite=()=>state.suite.map(s=>({...s,p:cases.find(v=>v.id===s.ref).p})).map(s=>({...s,safe:report(s.p,s.m).safe}))
let variant='baseline',uploaded=null
let current=example(),origin='Synthetic',transition='First observation'
function observe(next,label){
 const report=analyze(next)
 transition='First observation'
 if(origin===label&&current.ticket===next.ticket)transition=compare(analyze(current),report)
 current=next;origin=label;render()
}
let ledger=[],cursor=[],timer,loadSeq=0
const canMonitor=()=>S&&role!=='viewer'
const training=['pending','clean','reopened'].map((mode,i)=>{
 const r=analyze(example(mode))
 return {id:i+1,ticket:r.ticket,status:r.status,stamp:['10:01','10:03','10:05'][i]+' UTC',actor:'Lab replay',change:['Delivery missing','Receipt arrived','Reopened'][i],current:i===2,reviewers:[],issues:[...new Set(r.results.flatMap(j=>j.checks.filter(c=>c.status!=='Verified').map(c=>c.label)))]}
}).reverse()
async function refreshLedger(){
 const id=++loadSeq
 const [data,pulse]=await Promise.all([api('ledger'+(cursor.length?'?before='+cursor.at(-1):'')),api('monitor-status')])
 if(route==='monitor'&&id===loadSeq&&$('main')){
  if(JSON.stringify(data)!==JSON.stringify(ledger)){ledger=data;render()}
  $('#updated').textContent=pulse.status+(pulse.seconds==null?'':' · '+pulse.files+' files · '+pulse.errors+' rejected · last scan '+pulse.seconds+'s ago')+' · Checked '+new Date().toLocaleTimeString()
 }
}
function monitor(){
 const live=canMonitor(),data=live?ledger:training
 const open=data.filter(x=>x.current&&x.status!=='Verified')
 return head('Review history',live?'Private server · Refreshes every 10 seconds':'Training replay · One transfer, three observations',a('impact','Change impact','Layers','button primary'))+
 card(live?'Observation log':'How a closed ticket became an open finding',
 pad(live?'<span id="updated">Checking for new observations…</span><p>Only the latest verified observation can receive two independent sign-offs. Sign-off never changes access.</p>':'<p>Start with observation 1. A receipt arrives after the initial review. A later sync record then reveals that access returned during the same window.</p>')+
 table(['Review','Observation','Finding','Controls to check','Sign-offs',''],data.map(x=>[
 '<b>'+esc(x.ticket)+'</b><small>#'+x.id+' · '+esc(x.actor)+'</small>',esc(x.stamp)+'<small>'+esc(x.change)+'</small>',pill(x.status,x.status==='Failed'?'red':x.status==='Verified'?'teal':'gold')+(x.current?' <small>Latest</small>':''),esc(x.issues.join(', ')||'None'),live?esc(x.reviewers.map(u=>u.actor).join(', ')||'None'):'Training',
 b('inspect4:'+x.id,'Inspect')+(live&&x.current&&x.status==='Verified'&&x.actor!==user&&x.reviewers.length<2&&!x.reviewers.some(u=>u.actor===user)?b('review4:'+x.id,'Review & sign'):'')
 ]))+pad((cursor.length?b('newer4','Newer'):'')+(data.length===50?b('older4','Older'):'')+(live&&!data.length?'Save an observation from Change impact or start the folder watcher.':'')),pill(open.length+' open on page',open.length?'gold':'teal'))+
 card('How to interpret a review',pad('A failed access check can coexist with a successful workflow. Inspect the evidence before acting. A new observation requires fresh review. The replay uses fictional evidence.'))
}
function explain(){
 const r=analyze(current)
 return card('Investigation assistant',pad('<form id="investigate4" class="row"><input aria-label="Investigation question" name="question" placeholder="Why did access return?" maxlength="200" required><button class="primary">Ask</button></form><p>Local classifier · Answers use this observation only</p><div class="row">'+['Why was access restored?','Which jobs are affected?','What should I check next?'].map((s,i)=>b('prompt4:'+i,s)).join('')+'</div><div id="reply4" aria-live="polite"></div>'))
}
function answer4(q){
 const lines=investigate(analyze(current),q)
 $('#reply4').innerHTML='<h3>'+esc(q)+'</h3>'+lines.map(v=>'<p>'+esc(v)+'</p>').join('')
}

function igaPanel(r,tone){
 const g=r.governance,s=g?.latest
 const actions=b('igaDemo:conflict','Role still assigned')+b('igaDemo:drift','Access returned')+b('igaDemo:clear','Aligned')+b('igaPlan','Sample plan','Download')+b('igaSample','Snapshot template','Download')
 const detail=g?line('Source',esc(g.config.provider))+line('Identity',esc(g.config.identityId))+line('Entitlement',esc(g.config.entitlementId))+line('Membership check',pill(g.status,tone(g.status)))+'<p>'+esc(g.detail)+'</p>'+
 (s?table(['Snapshot','UTC','Membership','Removal decision','Provisioning'],g.history.slice().reverse().map(x=>[x.id,x.time,x.membership,x.decision,x.provisioning].map(esc))):'')+
 '<div class="row">'+b('igaOpen','Append snapshot','Plus')+b('igaBundle','Export updated plan','Download')+b('igaAsk','Explain comparison')+'</div><input type="file" id="igaFile" hidden accept=".json">':
 '<p>Optional. Use Open JSON to load a mapped plan. Your existing checks run independently when no IGA is configured.</p>'
 return card('Identity governance',pad('<div class="row">'+actions+'</div>'+detail),pill(g?'Mapped':'Optional'))
}

function impact(){
 const r=analyze(current),tone=s=>s==='Verified'?'teal':s==='Failed'?'red':'gold'
 const problem=r.results.flatMap(j=>j.checks.filter(c=>c.status!=='Verified').map(c=>[j.workflow,c.label,c.detail,c.refs.join(', ')]))
 const grouped=new Map()
 for(const row of problem){
  const key=JSON.stringify(row.slice(1))
  if(grouped.has(key))grouped.get(key)[0]+=', '+row[0]
  else grouped.set(key,row)
 }
 const unique=[...grouped.values()]
 const next=r.status==='Verified'?'Continue monitoring for changes.':r.status==='Failed'?'Investigate the failed controls. Keep offboarding on schedule.':'Collect the missing evidence before closing the review.'
 return head('Change impact','Trace dependencies and check workflow delivery after an access change.',b('input3','Open JSON','Plus')+b('sample3','Sample JSON','Download')+b('report3','Export report','FileText','primary'))+
 `<input type="file" id="impactFile" hidden accept=".json"><section><header><h2>${esc(r.ticket)} · ${esc(r.subject)}</h2>${pill(origin)}</header>
 <div class="pad"><div class="row">${b('demo3:pending','Missing delivery')}${b('demo3:clean','Clean handover')}${b('demo3:reopened','Late regrant')+a('monitor','Review history','FileClock','button')+(canMonitor()?b('save4','Save observation','Download'):'')}</div>
 <p>${esc(r.permission)} · ${esc(r.cutoff)} to ${esc(r.until)}</p></div></section>`+
 '<div class="verifygrid">'+card('Change review',pad(line('Ticket status',esc(r.ticketStatus))+line('Access and delivery',pill(r.operational,tone(r.operational)))+(r.governance?line('Overall review',pill(r.status,tone(r.status))):'')+line('Since last check',esc(transition))+'<p>'+next+'</p>'))+
 card('Evidence search',pad('<form id="evidenceSearch" class="row"><input name="terms" maxlength="100" placeholder="Try Roster sync" aria-label="Find evidence" required><button>Search records</button></form><div id="matches"><p>Search local records and control findings by source, workflow or ID.</p></div>'))+'</div>'+
 igaPanel(r,tone)+explain()+card('Potential impact before removal',table(['Workflow','Dependency','Historical runs','Approved runner'],r.results.map((j,i)=>[esc(j.workflow),esc(j.path.length>1?j.path.join(' → '):j.path.length?'Ran under this account':'Planned only'),esc(j.refs.join(', ')||'None'),esc(current.jobs[i].authorizedActor)]))+
 pad('Paths use past execution identities and declared input files. Confirm each dependency with the workflow owner.'))+
 (r.gaps.length?card('Unmapped activity',pad(r.gaps.map(esc).join('<br>'))):'')+
 (unique.length?card('Open findings',table(['Affected workflows','Check','Observation','Evidence'],unique.map(row=>row.map(esc)))):'')+
 card('After the change',r.results.map(j=>`<details><summary>${esc(j.workflow)} ${pill(j.status,tone(j.status))}</summary>${table(['Check','Result','Evidence','Details'],j.checks.map(c=>[esc(c.label),pill(c.status,tone(c.status)),esc(c.refs.join(', ')),esc(c.detail)]))}</details>`).join(''))+
 card('Timeline',table(['UTC','ID','Source','Event','Scope','Actor or output'],r.records.map(e=>[e.time,e.id,e.source,e.type,e.workflow||e.permission,e.actor||e.output||(e.active===false?'Inactive':e.active===true?'Active':'')].map(esc))))+
 pad('Use fictional records only. Saving an observation on the private server shares it with analysts and admins. Unsaved records remain in browser memory. Each check covers only the supplied window.')
}

function handover(){
 const pack=uploaded||sample(p.id,variant)
 const result=verify(pack)
 const color=s=>s==='Verified'?'teal':s==='Failed'?'red':'gold'
 const demo=!uploaded
 const alternatives=[['baseline','Original change'],['missing','Missing receipt'],['fixed','Corrected change']]
 const rows=result.checks.map(x=>[x.label,pill(x.status,color(x.status)),esc(x.detail),esc(x.refs.join(', ')||'None')])
 return head('Handover verification','Check access removal and workflow delivery against recorded evidence.',b('template','Sample JSON','Download')+b('verifyExport','Export verdict','FileText','primary'))+
 `<section><header><div class="row">${pill(demo?'Synthetic records':'Local file')}<b>${esc(pack.subject)} · ${esc(pack.workflow)}</b></div>
 <div class="row">${demo?select('verifyPerson',transfers.map(v=>v.p.name+' · '+v.id),p.name+' · '+t.id):b('example','Return to lab')}
 ${b('load','Open JSON','Plus')}<input type="file" hidden accept=".json,application/json" id="recordFile"></div></header>
 ${demo?pad('<div class="row">'+alternatives.map(([id,name])=>b('version:'+id,name,'',variant===id?'primary':'')).join('')+'</div>') :''}</section>
 <div class="verifygrid"><section><header><h2>Window verdict</h2>${pill(result.status,color(result.status))}</header>
 ${pad(`<p class="answer">${result.status==='Failed'?'Escalate the failed checks. Keep offboarding on schedule.':result.status==='Verified'?'All modeled checks passed for the supplied evidence window.':'Leave the handover open and collect the missing evidence.'}</p>`+line('Former access',esc(pack.permission))+line('Approved runner',esc(pack.authorizedActor))+line('Expected delivery',esc(pack.expectedOutput))+line('From',esc(pack.cutoff))+line('Through',esc(pack.until))+(demo?`<div class="row">${a('profile'+'/'+p.i,'Investigation')}${a('sim/'+p.i,'Simulate alternatives')}</div>`:''))}
 </section><section><header><h2>Control results</h2>${result.checks.filter(c=>c.status==='Verified').length} / ${result.checks.length} verified</header>${table(['Check','Result','Evidence','IDs'],rows)}</section></div>
 ${card('Supplied records',table(['ID','UTC','Source','Event','Observation'],pack.events.map(e=>[e.id,e.time,e.source,e.type,e.type==='run'?((e.actor||'Unknown')+' · '+(e.success===true?'Success':e.success===false?'Failed':'Unknown')):e.type==='receipt'?(e.output||'Missing output'):typeof e.active==='boolean'?(e.active?'Active':'Inactive'):e.permission||'Unknown'].map(esc))))}
 <small>${demo?'These are alternative synthetic evidence sets. Changing a simulation never creates proof.':'Your file stays in this tab and clears when you leave verification.'} Coverage and source identity are supplied assertions. Use de-identified lab data only.</small>`
}
async function loadPack(file){
 if(!file)return
 if(file.size>512000)throw Error('Choose a JSON file under 500 KB.')
 const obj=JSON.parse(await file.text())
 const result=verify(obj)
 if(result.checks[0]?.label==='Evidence format')throw Error(result.checks[0].detail)
 if(route==='verify'){uploaded=obj;render()}
}

function screens(){
 if(route==='resilience'||route==='twin')return '<div id="twinPanel">Loading scenario…</div>'
 if(route==='risk')return '<div id="riskPanel">Loading fictional bank evidence…</div><div class="row"><a href="../bank/">Wire exercise ↗</a>'+a('impact','Investigate a transfer')+a('monitor','Review history')+'</div>'
 if(route==='monitor')return monitor()
 if(route==='impact')return impact()
 if(route==='verify')return handover()
 if(route==='profile')return profile()
 if(['people','agents','cases'].includes(route))return directory()
 if(route==='sim')return sim()
 if(route==='tests')return head('Regression tests','Each saved plan replays 120 event orders.',a('sim','New test','Plus','button')+(role!=='viewer'&&state.suite.length?b('rerun','Run suite','Play','primary'):''))+card('Saved plans',state.suite.length?table(['Case','Identity','Plan','Safe orders',''],suite().map(s=>[a('sim/'+s.p.i+'/'+s.m,s.ref),s.p.name,controls.filter((c,i)=>bits[i]&s.m).join(' · ')||'Baseline',pill(s.safe+'/120',s.safe===120?'teal':'red'),role==='viewer'?'':b('remove:'+s.ref+':'+s.m,'Remove')])):pad('Save a plan in the simulator to create your first regression.'))
 if(route==='contracts')return head('Access contracts','Select a control to inspect matching cases.')+card('Control catalog',table(['Finding','Required state','Cases'],Object.entries(rules).map(([k,v])=>[a('cases/'+k,v[0]),v[2],cases.filter(c=>c.code===k).length])))
 if(route==='log')return head('Review log','Actions by reviewers. Reviewing a case never changes a grant.',b('export','Export','Download'))+card('Review activity',table(['Time UTC','Actor','Action','Reference','Record'],state.trail.map(v=>[v.time.slice(0,16),v.actor,v.action,v.ref,v.value].map(esc))))
 if(route==='sources')return head('Data sources','The private server can import lab snapshots separately from this training dataset.')+card('Identity governance',pad('Read-only midPoint capture and mapped JSON snapshots. No directory connection required.'),a('impact','Compare IGA','Layers','button'))+card('Northstar Bank',pad(line('Identity events',events.length)+line('Security groups',200)+line('Departments',15)+line('Model',ai?'Local + optional OpenAI':'Local intent classifier')+line('Review storage',S?'Private database':'This browser')),pill('Synthetic'))+card('Lab snapshots',pad(['Entra','AD','Jira'].map(k=>line(k,sources.includes(k)?b('inspect:'+k,'Inspect'):'Not connected')).join('')))+card('Application catalog',table(['Application','Groups'],apps.map((x,i)=>[x,groups.filter((g,j)=>j%50===i).join(' · ')])))
 return home()
}
function render(){
 const section=route==='profile'?'people':route
 $('#app').innerHTML=`<aside><div class="brand"><svg width="34" height="34" viewBox="0 0 40 40"><path d="M1 34L20 3 28 15 17 34Z" fill="#7595ff"/><path d="M22 34L30 19 39 34Z" fill="#65ddce"/><path fill="white" d="M5 24L34 13 15 26Z"/></svg>AccessPilot <small>AI</small></div>${nav.map(([u,s,k],i)=>([0,4,13].includes(i)?'<label>'+({0:'Workspace',4:'Engineering',13:'System'})[i]+'</label>':'')+a(u,s+(i===1?'<span>'+active().length+'</span>':''),k,u===section?'on':'')).join('')}<div class="tenant">${['risk','twin','resilience'].includes(route)?'Zegs Bank':'Northstar Bank'}<small>Synthetic lab</small></div></aside><div class="work"><div class="top">${b('menu','Menu','Menu','mobile')}<span>${ic('Layers')} Workspace / <b>${nav.find(n=>n[0]===section)?.[1]||'Overview'}</b></span>${b('search','Search identities, cases…','Search','search')}${b('info','Help','CircleHelp','plain')}${b('account',esc(user.split(' ').map(v=>v[0]).join('').slice(0,2).toUpperCase()),'','self')}</div><main>${screens()}</main></div>`
 const target=$('#twinPanel')
 if(target)Promise.all([import('./twin.mjs?v=12'),import('./bank-risk.mjs?v=10')]).then(([t,b])=>{
  if(target.isConnected)(route==='resilience'?t.resilienceView:t.twinView)(target,b.bankModel())
 }).catch(()=>{target.textContent='Scenario unavailable. Refresh to retry.'})
 const panel=$('#riskPanel')
 if(panel)import('./bank-risk.mjs?v=10').then(m=>{if(panel.isConnected)m.showBank(panel)}).catch(()=>{panel.textContent='Could not load the risk model. Refresh to retry.'})
}
function navigate(){
 clearInterval(timer);loadSeq++;cursor=[];ledger=[]
 dlg.close()
 let [url,v,plan]=location.hash.slice(1).split('/')
 route=url||'home';p=people[Number(v)]||people[0]
 uploaded=null;variant='baseline'
 if(['sim','verify'].includes(route)&&issues(p)!=='restore')p=people[0]
 t=caseOf(p);step=p.events.length-1;reply=null;m=plans.includes(+plan)?+plan:0;page=seq=0;q=''
 filter=url==='cases'?(rules[v]?.[0]|| (v==='Critical'?v:'All')):'All';phase='Open'
 render();window.scrollTo(0,0)
 if(route==='monitor'&&canMonitor()){
  const update=()=>refreshLedger().catch(()=>{if($('#updated'))$('#updated').textContent='Refresh failed. Displayed observations may be stale.'})
  update();timer=setInterval(update,10000)
 }
}
async function action(data){
 const [op,k,j]=data.split(':')
 switch(op){
 case 'igaDemo':observe(demoIGA(example(k==='drift'?'reopened':'clean'),k),'Synthetic IGA');break
 case 'igaPlan':{const d=demoIGA(example('clean'),'clear');delete d.igaHistory;exportData(d);break}
 case 'igaSample':exportData(demoIGA(example('clean'),'clear').igaHistory[0]);break
 case 'igaBundle':exportData(current);break
 case 'igaOpen':$('#igaFile').click();break
 case 'igaAsk':answer4('What does the IGA report?');$('#reply4').scrollIntoView({block:'center'});break
 case 'prompt4':answer4(['Why was access restored?','Which jobs are affected?','What should I check next?'][k]);break
 case 'older4':cursor.push(ledger.at(-1).id);await refreshLedger();break
 case 'newer4':cursor.pop();await refreshLedger();break
 case 'save4':modal('Save to private review history',pad(esc(current.ticket)+' · The complete evidence will be stored on this server for analysts and admins. Only use approved lab records.')+b('commit4','Save evidence'));break
 case 'commit4':await api('ledger',current);dlg.close();location.hash='monitor';break
 case 'inspect4':{
 const d=canMonitor()?await api('ledger/'+k):example(['pending','clean','reopened'][+k-1])
 current=d;origin=canMonitor()?'Private observation':'Synthetic replay';transition=(canMonitor()?ledger:training).find(v=>v.id===+k)?.change||'Saved'
 location.hash='impact';break}
 case 'review4':{
 const item=analyze(await api('ledger/'+k))
 modal('Independent review',pad(esc(item.ticket)+' · '+esc(item.subject)+' · '+esc(item.permission)+' · '+esc(item.until)+(item.governance?'<p>'+esc(item.governance.config.provider)+' · '+esc(item.governance.detail)+' · '+esc(item.governance.latest?.id)+'</p>':''))+table(['Workflow','Checks'],item.results.map(j=>[esc(j.workflow),esc(j.checks.map(c=>c.label+' '+c.status+' ['+c.refs.join(', ')+']').join(' · '))]))+b('sign4:'+k,'Sign observation #'+k))
 break}
 case 'sign4':await api('ledger/'+k+'/sign',{});dlg.close();await refreshLedger();break
 case 'demo3':observe(example(k),'Synthetic');break
 case 'sample3':exportData(example('clean'));break
 case 'report3':exportData({origin,transition,report:analyze(current)});break
 case 'input3':$('#impactFile').click();break
 case 'load':$('#recordFile').click();break
 case 'version':variant=k;render();break
 case 'template':exportData(sample(p.id,'fixed'));break
 case 'verifyExport':{const pack=uploaded||sample(p.id,variant);exportData({origin:uploaded?'local':'synthetic',evidence:pack,verdict:verify(pack)});break}
 case 'example':uploaded=null;variant='baseline';render();break
 case 'close':dlg.close();break
 case 'menu':$('aside').classList.toggle('open');break
 case 'info':modal('AccessPilot AI','Start with IAM-1042. Rewind Maya’s transfer, inspect inherited access and test competing fixes. This private lab uses synthetic identities and a fixed clock.');break
 case 'account':modal('Account',line(esc(user),esc(role))+(S?b('logout','Sign out'):''));break
 case 'logout':await api('logout',{});location.reload();break
 case 'range':days=days===14?7:14;render();break
 case 'search':modal('Workspace search','<input id="search" placeholder="Name, case or department"><div id="matches"></div>');$('#search').focus();$('#search').dispatchEvent(new Event('input',{bubbles:true}));break
 case 'next':case 'prev':page+=op==='next'?1:-1;$('#rows').innerHTML=rows();break
 case 'history':modal('Event history',p.events.map((e,i)=>line(b('step:'+i,e.ref),e.time+' · '+e.src+' · '+e.op+' '+e.detail)).join(''));break
 case 'step':dlg.close();step=+k;$('#step').value=step;$('#graph').innerHTML=graph();$('#step').scrollIntoView({block:'center'});break
 case 'grant':{
 const holders=people.filter(x=>paths(x).some(r=>r.at(-1)===+k))
 modal(groups[k],line('Current holders',holders.length)+holders.map(x=>a('profile/'+x.i,who(x),'','result')).join(''));break}
 case 'ask':reply=ask(p,k);$('#answer').innerHTML=answer();break
 case 'note':modal('Review note','<form id="note"><textarea maxlength="600" name="text" placeholder="Synthetic observations only" required></textarea><button class="primary">Save note</button></form>');break
 case 'best':m=plans.filter(m=>report(p,m).safe===120).sort((x,y)=>bits.filter(i=>x&i).length-bits.filter(i=>y&i).length)[0];render();break
 case 'reset':m=seq=0;render();break
 case 'save':if(state.suite.some(s=>s.ref===t.id&&s.m===m))toast('Plan already saved');else await save('save',t.id,String(m));break
 case 'remove':await save('remove',k,j);break
 case 'rerun':await save('run','suite',suite().filter(s=>s.safe===120).length+' of '+state.suite.length+' passed');location.hash='log';break
 case 'export':exportData(route==='sim'?{subject:p,plan:m,results:orders.map(o=>({order:o,...run(o,m,p)}))}:route==='profile'?{identity:p,paths:paths(p).map(r=>r.map(g=>groups[g])),findings:findings(p).map(k=>rules[k]),notes:state.trail.filter(v=>v.ref===t?.id)}:route==='log'?state.trail:{synthetic:true,cases,statuses:state.statuses});break
 case 'inspect':{const x=await api('snapshot/'+k);modal(k+' · First 200 records',table(['Subject','Event','State'],x.map(row=>row.map(esc))));break}
 case 'model':{const x=await api('summarize',{ref:p.id});modal('AI draft',esc(x.text));break}
 }
}
const fail=e=>toast(e.message)
document.addEventListener('click',e=>{
 if(e.target.closest('a')){dlg.close();$('aside')?.classList.remove('open')}
 const target=e.target.closest('[data-do]');if(target)action(target.dataset.do).catch(fail)
})
document.addEventListener('input',({target:x})=>{
 if(x.id==='query'){q=x.value;page=0;$('#rows').innerHTML=rows()}
 if(x.id==='search')$('#matches').innerHTML=people.filter(v=>[v.id,v.name,v.dept,caseOf(v)?.id].join(' ').toLowerCase().includes(x.value.toLowerCase())).slice(0,10).map(v=>a('profile/'+v.i,who(v),'','result')).join('')||'No matches'
 if(x.id==='order'){seq=+x.value;$('#number').textContent=seq+1;$('#trace').innerHTML=trace()}
 if(x.id==='step'){step=+x.value;$('#graph').innerHTML=graph()}
})
document.addEventListener('change',({target:x})=>{
 if(x.dataset.bit){m^=+x.dataset.bit;$('#results').innerHTML=result()}
 if(x.id==='filter'||x.id==='phase'){if(x.id==='filter')filter=x.value;else phase=x.value;page=0;render()}
 if(x.id==='decision')save('review',t.id,x.value).catch(fail)
 if(x.id==='igaFile'&&x.files.length){
 const file=x.files[0],base=current;x.value=''
 if(file.size>16000)return toast('Use a snapshot under 16 KB')
 file.text().then(raw=>{
  if(route!=='impact'||current!==base)return
  const updated=attach(base,JSON.parse(raw))
  transition=compare(analyze(base),analyze(updated));current=updated;origin='Local file';render()
 }).catch(()=>toast('Snapshot rejected. Check mapping, time and record ID.'))
 }
 if(x.id==='impactFile'&&x.files.length){
 const f=x.files[0];x.value=''
 if(f.size>1000000)return toast('Use a file under 1 MB')
 f.text().then(s=>{if(route==='impact')observe(JSON.parse(s),'Local file')}).catch(()=>toast('Invalid or older evidence. Previous results retained.'))
 }
 if(x.id==='recordFile')loadPack(x.files[0]).catch(()=>{x.value='';modal('File not loaded','Check the sample format and the size limit of 500 KB. The previous records are still displayed.')})
 if(x.id==='verifyPerson')location.hash='verify/'+cases.find(v=>v.id===x.value.split(' · ').at(-1)).p.i
 if(x.id==='scenario')location.hash='sim/'+cases.find(v=>v.id===x.value.split(' · ').at(-1)).p.i
})
document.addEventListener('submit',e=>{
 e.preventDefault();const data=Object.fromEntries(new FormData(e.target))
 if(e.target.id==='investigate4')answer4(data.question)
 if(e.target.id==='evidenceSearch')$('#matches').innerHTML=lookup(analyze(current),data.terms).map(s=>'<p>'+esc(s)+'</p>').join('')||'<p>No matching evidence</p>'
 if(e.target.id==='login')api('login',data).then(init).catch(fail)
 if(e.target.id==='ask'){reply=ask(p,data.query);$('#answer').innerHTML=answer()}
 if(e.target.id==='note'&&data.text.trim()){dlg.close();save('note',t.id,data.text.trim()).catch(fail)}
})
window.addEventListener('hashchange',()=>{if($('main'))navigate()})
init().catch(fail)
