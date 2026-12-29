const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const elements = {reset:{},grid:{},total:{},answer:{}}
const buttons = ['approve','create','both'].map(choice=>({dataset:{choice},setAttribute(k,v){this[k]=v}}))
const document = {getElementById:key=>elements[key],querySelectorAll:()=>buttons}
const context = vm.createContext({document})
for(const file of ['compare.js','bank.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),context)
function check(n){
  assert.equal(elements.total.textContent,n)
  assert.equal(elements.grid.innerHTML.split('✓').length-1,n)
}
check(14)
buttons.forEach((button,i)=>{
 button.onclick()
 check([10,12,8][i])
 assert.equal(elements.answer.className,i===0?'good':'')
 assert.equal(button['aria-pressed'],'true')
})
elements.reset.onclick()
check(14)
console.log('Wire review, pairing grid and reset passed')
