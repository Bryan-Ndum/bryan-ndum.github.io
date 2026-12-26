import {readFileSync} from 'node:fs'
import {analyze} from '../dist/impact.mjs'
try{
 const d=JSON.parse(readFileSync(0,'utf8'))
 const r=analyze(d)
 if(d.records.some(e=>e.time>d.until||e.subject!==d.subject))throw Error()
 if(r.results.some(j=>j.checks.some(c=>c.label==='Evidence format')))throw Error()
 console.log(JSON.stringify({status:r.status,issues:[...new Set([...(r.governance&&r.governance.status!=='Verified'?['IGA · '+r.governance.detail]:[]),...r.gaps,...r.results.flatMap(j=>j.checks.filter(c=>c.status!=='Verified').map(c=>c.label))])].slice(0,25)}))
}catch{process.exitCode=2}
