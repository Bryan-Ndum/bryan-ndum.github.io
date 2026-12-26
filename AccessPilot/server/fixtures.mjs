import {people,cases} from '../dist/core.mjs'
import {writeFileSync} from 'node:fs'
writeFileSync(new URL('cases.json',import.meta.url),JSON.stringify(Object.fromEntries(cases.map(({id,p,code})=>[id,{code,ref:p.id,events:p.events.map(e=>e.ref+' '+e.time+' '+e.op+' '+e.detail)}]))))
