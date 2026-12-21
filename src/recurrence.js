// Pasikartojančių užduočių terminai: kitas terminas skaičiuojamas nuo paskutinio atlikimo dienos.

export const UNITS = { day: 'd.', week: 'sav.', month: 'mėn.' }
export const UNIT_NAMES = { day: 'dienų', week: 'savaičių', month: 'mėnesių' }

export const isRecurring = (t) => t.recurrence && t.recurrence !== 'none'

export function recLabel(t) {
  if (!isRecurring(t)) return 'Vienkartinė'
  const n = t.recur_n || 1
  const u = t.recur_unit || 'day'
  if (n === 1) return u === 'day' ? 'Kasdien' : u === 'week' ? 'Kas savaitę' : 'Kas mėnesį'
  return `Kas ${n} ${UNITS[u]}`
}

export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parseDay = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d) }
export const todayIso = () => iso(new Date())

export function addInterval(dayIso, n, unit) {
  const d = parseDay(dayIso)
  if (unit === 'month') {
    const day = d.getDate()
    d.setDate(1)
    d.setMonth(d.getMonth() + n)
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    d.setDate(Math.min(day, last))
  } else {
    d.setDate(d.getDate() + n * (unit === 'week' ? 7 : 1))
  }
  return iso(d)
}

/**
 * Pasikartojančios užduoties būsena.
 * completions – šios užduoties neatmesti atlikimai, kurie „skaičiuojasi“ (pagal vykdytojus).
 * Grąžina { status: 'open'|'pending'|'approved', due, last }
 */
export function recurringState(task, completions, today = todayIso()) {
  const sorted = [...completions].sort((a, b) => (a.completed_at < b.completed_at ? 1 : -1))
  const last = sorted[0]
  if (!last) return { status: 'open', due: task.due_date || null, last: null }
  const lastDay = iso(new Date(last.completed_at))
  const due = addInterval(lastDay, task.recur_n || 1, task.recur_unit || 'day')
  if (today < due) return { status: last.status, due, last }
  return { status: 'open', due, last }
}
