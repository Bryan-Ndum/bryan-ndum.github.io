// Compare two duties using direct group assignments. No account writes.
function compareDuties(people, id, duties, removed = []) {
  const employee = people.find(p => p.id === id)
  if (!employee || employee.status === 'Unknown' || duties.length !== 2 ||
      new Set(duties).size !== 2 || removed.some(k => !duties.includes(k))) {
    throw new Error('Choose a known employee and a valid pair of duties.')
  }
  const kept = employee.actual.filter(k => !removed.includes(k))
  const holders = duties.map(key => people.filter(p =>
    ['Employed', 'Transferred'].includes(p.state) && p.status !== 'Unknown' &&
    (p.id === id ? kept : p.actual).includes(key)
  ).map(p => p.id))
  const pairs = holders[0].reduce((sum, maker) =>
    sum + holders[1].filter(checker => checker !== maker).length, 0)
  const lost = employee.expected.filter(k => employee.actual.includes(k) && !kept.includes(k))
  const excess = duties.filter(k => kept.includes(k) && !employee.expected.includes(k))
  const conflict = duties.every(k => kept.includes(k))
  const gap = duties.filter(k => employee.expected.includes(k) && !kept.includes(k))
  const incomplete = people.some(p => p.status === 'Unknown')
  const outcome = conflict ? 'Conflict remains' : lost.length ? 'Required access lost'
    : gap.length || excess.length ? 'Role mismatch' : incomplete ? 'Incomplete evidence'
    : !pairs ? 'No two-person coverage' : 'Role match'
  return {holders, pairs, conflict, lost, gap, excess, incomplete, outcome}
}
if (typeof module !== 'undefined') module.exports = {compareDuties}
