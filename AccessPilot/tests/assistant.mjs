import {test} from 'node:test'
import assert from 'node:assert/strict'
import {classify,investigate} from '../dist/investigate.mjs'
import {analyze,example} from '../dist/impact.mjs'
test('local intent routing and abstention',()=>{
 for(const [q,k] of [['Was my permission revoked?','history'],['Who ran this process?','identity'],['Was the batch delivered?','delivery'],['Which workflows could break?','impact'],['What should we investigate?','next'],['Tell me the weather',null],['',null]])assert.equal(classify(q),k)
})
test('only cite observed grants',()=>{
 const ask=m=>investigate(analyze(example(m)),'Why was access restored?').join(' ')
 assert.match(ask('reopened'),/Roster sync.*G9/)
 assert.doesNotMatch(ask('clean'),/G9/)
})
test('recommendation names the missing delivery and cites the run',()=>{
 const text=investigate(analyze(example('pending')),'next steps').join(' ')
 assert.match(text,/Settlement report.*receipt.*R11/)
})
