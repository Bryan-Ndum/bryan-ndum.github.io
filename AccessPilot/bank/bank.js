const duties = ['wire-create','wire-approve']
const [create, approve] = duties
const staff = [
  ['Louis',[create,approve]], ['B',[create]], ['C',[create]], ['D',[create]], ['E',[create]],
  ['F',[approve]], ['G',[approve]]
].map(([id,actual])=>({id,actual,expected:id==='Louis'?[create]:actual,status:'Disabled',state:'Employed'}))
const changes = {none:[],approve:[approve],create:[create],both:duties}
const baseline = compareDuties(staff,'Louis',duties)
const $ = id => document.getElementById(id)
function draw(choice) {
  const result = compareDuties(staff,'Louis',duties,changes[choice])
  const [creators,approvers] = result.holders
  $('total').textContent = result.pairs
  const cells = ['<small>Creator ↓</small>',...baseline.holders[1].map(x=>'<small>'+x+' approves</small>')]
  for (const maker of baseline.holders[0]) {
    cells.push('<small>'+maker+'</small>')
    for (const checker of baseline.holders[1]) {
      const off = !creators.includes(maker) || !approvers.includes(checker)
      cells.push(off?'<i class="off">−</i>':maker===checker?'<i class="same">×</i>':'<i>✓</i>')
    }
  }
  $('grid').innerHTML=cells.join('')
  const [title,reason] = {
    none:['One person holds both permissions','Each check marks a creator and a different approver. The orange square shows why Louis cannot count as his own check.'],
    approve:['The right fit for his role','Louis keeps creating wires. Two other people can approve them. He can no longer do both jobs in this model.'],
    create:['The conflict clears, but his job breaks','Louis loses the ability to prepare wires and keeps an approval permission outside his role. More possible teams can hide a bad decision.'],
    both:['Too much access removed','Louis loses his approval permission and the ability to do his assigned work. Try removing approval alone.']
  }[choice]
  $('answer').className=result.outcome==='Role match'?'good':''
  $('answer').innerHTML='<strong>'+title+'</strong><p>'+reason+'</p><small>'+creators.length+' creators · '+approvers.length+' approvers · '+result.pairs+' valid pairs</small>'
  document.querySelectorAll('[data-choice]').forEach(b=>b.setAttribute('aria-pressed',String(choice===b.dataset.choice)))
}
document.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>draw(b.dataset.choice))
$('reset').onclick=()=>draw('none')
draw('none')
