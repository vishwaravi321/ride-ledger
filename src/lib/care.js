// Personal care tasks: the rider's own routine checks between service-centre visits
// (chain lube, tyre pressure, oil level...). Pure functions, unit tested.
//
// Task shape:
//   { id, name, everyKm, everyDays, lastDate, lastOdometer, history: [{ date, odometer, note }], notes }
// everyKm / everyDays: 0 means "not by this measure". lastDate '' and lastOdometer null mean
// never done: tracking starts at the first Done.

// Starting suggestions; every number is editable per task.
export const SUGGESTED_TASKS = [
  { name: 'Chain clean & lube', everyKm: 600, everyDays: 30 },
  { name: 'Chain slack check', everyKm: 1000, everyDays: 30 },
  { name: 'Tyre pressure check', everyKm: 0, everyDays: 7 },
  { name: 'Engine oil level check', everyKm: 1000, everyDays: 14 },
  { name: 'Brakes check (lever play, wear)', everyKm: 0, everyDays: 30 },
  { name: 'Lights, horn & indicators', everyKm: 0, everyDays: 14 },
  { name: 'Battery terminals check', everyKm: 0, everyDays: 90 },
  { name: 'Clutch & throttle cable lube', everyKm: 3000, everyDays: 90 },
  { name: 'Wash & clean', everyKm: 0, everyDays: 14 },
  { name: 'Insurance renewal', everyKm: 0, everyDays: 365 },
  { name: 'PUC renewal', everyKm: 0, everyDays: 365 },
]

export const SOON = 0.85 // share of the interval after which a task shows as "soon"
export const HISTORY_LIMIT = 20

const DAY = 86400000

function daysBetween(fromIso, today) {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((t - new Date(fromIso + 'T00:00:00')) / DAY)
}

function addDays(iso, days) {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + days)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// state: 'new' (never done), 'due' (interval reached), 'soon', 'ok'.
// progress: the larger of km and days used, as a share of the interval (1 = due).
export function taskStatus(task, odometerNow, today = new Date()) {
  const everyKm = Number(task.everyKm) || 0
  const everyDays = Number(task.everyDays) || 0
  if (!task.lastDate) return { state: 'new', progress: 0, kmLeft: null, daysLeft: null, dueKm: null, dueDate: null }

  const daysSince = Math.max(0, daysBetween(task.lastDate, today))
  const hasKm = everyKm > 0 && Number.isFinite(task.lastOdometer) && odometerNow !== null
  const kmSince = hasKm ? Math.round(Math.max(0, odometerNow - task.lastOdometer) * 10) / 10 : null

  const parts = []
  if (hasKm) parts.push(kmSince / everyKm)
  if (everyDays > 0) parts.push(daysSince / everyDays)
  const progress = parts.length ? Math.max(...parts) : 0

  return {
    state: progress >= 1 ? 'due' : progress >= SOON ? 'soon' : 'ok',
    progress,
    kmSince,
    daysSince,
    kmLeft: hasKm ? Math.round((everyKm - kmSince) * 10) / 10 : null,
    daysLeft: everyDays > 0 ? everyDays - daysSince : null,
    dueKm: hasKm ? task.lastOdometer + everyKm : null,
    dueDate: everyDays > 0 ? addDays(task.lastDate, everyDays) : null,
  }
}

const ORDER = { due: 0, soon: 1, ok: 2, new: 3 }

export function careList(tasks, odometerNow, today = new Date()) {
  return tasks
    .map((t) => ({ ...t, status: taskStatus(t, odometerNow, today) }))
    .sort((a, b) => ORDER[a.status.state] - ORDER[b.status.state] || b.status.progress - a.status.progress || a.name.localeCompare(b.name))
}

// The task after a Done: last date and odometer move, and the event joins the history.
export function markDone(task, { date, odometer, note = '' }) {
  const odo = odometer === '' || odometer === null || odometer === undefined ? null : Number(odometer)
  const event = { date, odometer: odo, note: note.trim().slice(0, 200) }
  // Done can be logged late; the latest date stays the reference.
  const isLatest = !task.lastDate || date >= task.lastDate
  const history = [...(task.history ?? []), event].sort((a, b) => a.date.localeCompare(b.date)).slice(-HISTORY_LIMIT)
  return {
    ...task,
    lastDate: isLatest ? date : task.lastDate,
    lastOdometer: isLatest ? odo : task.lastOdometer,
    history,
  }
}

// Human text for the status line, e.g. "120 km or 9 days left", "overdue by 80 km".
export function statusText(status) {
  if (status.state === 'new') return 'Not started yet'
  const km = (n) => `${n.toLocaleString('en-IN')} km`
  const bits = []
  if (status.kmLeft !== null) bits.push(status.kmLeft >= 0 ? km(status.kmLeft) : `${km(-status.kmLeft)} over`)
  if (status.daysLeft !== null)
    bits.push(status.daysLeft >= 0 ? `${status.daysLeft} day${status.daysLeft === 1 ? '' : 's'}` : `${-status.daysLeft} days over`)
  if (status.state === 'due') {
    const over = []
    if (status.kmLeft !== null && status.kmLeft <= 0) over.push(status.kmLeft === 0 ? 'due now' : `${km(-status.kmLeft)} over`)
    if (status.daysLeft !== null && status.daysLeft <= 0) over.push(status.daysLeft === 0 ? 'due today' : `${-status.daysLeft} days over`)
    return `Due: ${[...new Set(over)].join(', ')}`
  }
  return `${bits.join(' or ')} left`
}
