// Multinomial naive Bayes routes a question to a bounded evidence view.
const corpus={
 history:'access came back restored returned permission reappeared grant regrant late sync roster removed removal revoked still active who changed access why failed access grant history',
 delivery:'output received delivery receipt result missing delivered file batch destination produced reached report missing delivery proof',
 identity:'runner identity actor executed who ran run job service account delegated authority impersonation runtime credentials executed workflow',
 impact:'impact affected dependency dependencies downstream break breaks disrupt disruption relies rely affected processes jobs workflows before transfer removal outage',
 next:'next step steps investigate fix remediation resolve recommendation action actions should do check evidence collect proceed'
}
const words=s=>s.toLowerCase().match(/[a-z]+/g)||[]
const models=Object.entries(corpus).map(([key,doc])=>[key,words(doc)])
const vocab=new Set(models.flatMap(m=>m[1]))
export function classify(q){
 const terms=words(q).filter(w=>vocab.has(w))
 if(!terms.length)return null
 const score=models.map(([key,list])=>[key,terms.reduce((s,w)=>s+Math.log((1+list.filter(x=>x===w).length)/(list.length+vocab.size)),0)]).sort((a,b)=>b[1]-a[1])
 return score[0][1]-score[1][1]<0.25?null:score[0][0]
}
export function investigate(r,q){
 const g=r.governance
 if(/\b(iga|governance|midpoint|provisioning|membership)\b/i.test(q)){
  if(!g)return ['No IGA is mapped to this observation.']
  const x=g.latest
  return [g.config.provider+' · '+g.status+' · '+g.detail,'Access and delivery · '+r.operational,...(x?[x.membership+' membership · removal decision '+x.decision+' · provisioning '+x.provisioning+' ['+x.id+']']:[])]
 }
 const topic=classify(q)
 if(!topic)return ['I could not match that question. Try asking about restored access, affected jobs, delivery, runtime identities or next steps.']
 if(topic==='impact')return [...r.results.map(j=>j.path.length?j.path.join(' → ')+' · historical evidence '+j.refs.join(', '):j.workflow+' · planned only'),...r.gaps]
 const answers=new Set()
 if(g&&topic==='next'&&g.status!=='Verified')answers.add(g.config.provider+' · '+g.detail)
 if(topic==='next')for(const gap of r.gaps)answers.add(gap)
 for(const j of r.results)for(const c of j.checks){
  const shared=['Grant history','Effective access'].includes(c.label)
  const selected=topic==='next'?c.status!=='Verified':topic==='history'?shared:topic==='identity'?['Runtime identity','Delegated authority'].includes(c.label):['Delivery','Workflow run','Run coverage'].includes(c.label)
  if(!selected)continue
  const follow={'Grant history':'Compare directory removals with later sync events.','Effective access':'Confirm the final effective permission.','Delivery':'Request the destination receipt for this run.','Runtime identity':'Compare the execution log with the approved identity.','Delegated authority':'Review active delegation at the cutoff.','Workflow run':'Check scheduler completion records.','Run coverage':'Confirm the full scheduler history.'}
  answers.add((shared?r.permission:j.workflow)+' · '+c.status+' · '+c.detail+' '+(topic==='next'?(follow[c.label]||'Review source coverage.'):'')+' ['+(c.refs.join(', ')||'No matching record')+']')
 }
 if(topic==='history')for(const e of r.records)if(['grant','remove'].includes(e.type)&&e.time>=r.cutoff)answers.add(e.time+' · '+e.source+' · '+e.type+' ['+e.id+']')
 return answers.size?[...answers]:[r.status==='Verified'?'All supplied checks passed. Continue monitoring this window.':'Insufficient matching evidence. Review the source records.']
}
