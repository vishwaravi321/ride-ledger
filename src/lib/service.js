// Service and maintenance records. Pure functions, unit tested.
//
// Service shape:
//   { id, date: 'YYYY-MM-DD', odometer, category, workshop, items: [{ part, action, cost }],
//     labour, total, notes }
// `total` is what was paid for the visit. Item costs and labour are optional detail; when
// they are given, the form pre-fills total with their sum.

export const CATEGORIES = ['Scheduled service', 'Repair', 'Other']
export const ACTIONS = ['Replaced', 'Checked', 'Adjusted', 'Cleaned', 'Topped up', 'Repaired']

// Common parts and jobs on a single-cylinder bike. The form also accepts anything typed in.
export const COMMON_PARTS = [
  'Engine oil', 'Oil filter', 'Air filter', 'Spark plug', 'Chain lube & clean', 'Chain sprocket kit',
  'Front brake pads', 'Rear brake pads', 'Rear brake shoe', 'Brake fluid', 'Clutch cable', 'Clutch plates',
  'Accelerator cable', 'Battery', 'Front tyre', 'Rear tyre', 'Front tube', 'Rear tube', 'Fork oil',
  'Fork seals', 'Wheel bearings', 'Steering bearings', 'Valve clearance', 'Headlamp bulb', 'Horn',
  'Indicator', 'Mirror', 'Washing', 'Wheel alignment', 'Puncture',
]

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d
const key = (part) => part.trim().toLowerCase().replace(/\s+/g, ' ')

export function itemsSum(items) {
  return items.reduce((t, i) => t + (Number(i.cost) || 0), 0)
}

export function sortServices(services) {
  return [...services].sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer || (a.createdAt ?? 0) - (b.createdAt ?? 0))
}

// Latest reading from any record: fills and services both carry an odometer.
export function currentOdometer(...lists) {
  const all = lists.flat().map((r) => r.odometer).filter((n) => Number.isFinite(n))
  return all.length ? Math.max(...all) : null
}

// For every part ever logged: the latest time it was replaced, and the latest time anything
// was done to it, with km and days since then.
export function partHistory(services, odometerNow, today = new Date()) {
  const out = new Map()
  for (const s of sortServices(services)) {
    for (const item of s.items ?? []) {
      if (!item.part?.trim()) continue
      const k = key(item.part)
      const row = out.get(k) ?? { part: item.part.trim(), times: 0, totalCost: 0, last: null, lastReplaced: null }
      row.times += 1
      row.totalCost += Number(item.cost) || 0
      const event = { date: s.date, odometer: s.odometer, action: item.action, cost: Number(item.cost) || 0, serviceId: s.id }
      row.last = event
      if (item.action === 'Replaced') row.lastReplaced = event
      out.set(k, row)
    }
  }
  const since = (ev) =>
    ev && {
      ...ev,
      kmSince: odometerNow !== null ? round(Math.max(0, odometerNow - ev.odometer), 1) : null,
      daysSince: Math.max(0, Math.round((startOfDay(today) - new Date(ev.date + 'T00:00:00')) / 86400000)),
    }
  return [...out.values()]
    .map((r) => ({ ...r, totalCost: round(r.totalCost), last: since(r.last), lastReplaced: since(r.lastReplaced) }))
    .sort((a, b) => b.last.date.localeCompare(a.last.date) || a.part.localeCompare(b.part))
}

export function serviceSummary(services, today = new Date()) {
  const year = String(today.getFullYear())
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0]))
  for (const s of services) byCategory[s.category in byCategory ? s.category : 'Other'] += s.total
  const total = services.reduce((t, s) => t + s.total, 0)
  const sorted = sortServices(services)
  return {
    visits: services.length,
    total: round(total),
    thisYear: round(services.filter((s) => s.date.startsWith(year)).reduce((t, s) => t + s.total, 0)),
    byCategory: Object.fromEntries(Object.entries(byCategory).map(([k, v]) => [k, round(v)])),
    // Repairs as a share of service spend: high means things are breaking rather than being maintained.
    repairShare: total ? round(byCategory.Repair / total, 3) : null,
    lastService: sorted.filter((s) => s.category === 'Scheduled service').at(-1) ?? null,
  }
}

// Running cost per km = fuel per km + service per km, each over the distance it covers.
// Fuel and service records can start at different odometer readings (service history often
// goes back further), so one total over one distance would mix them up. Fuel per km comes from
// the full-tank method when available; service per km is spend over all km on record.
// Below this much history a single service bill gives a meaningless per-km figure
// (₹6,000 over 11 km), so service and all-in per km stay empty until there is enough.
export const MIN_SERVICE_KM = 1000

// others: running expenses besides fuel and service (supplies, insurance, PUC...), per km over the same distance.
export function runningCost(entries, services, fuelPerKm = null, others = []) {
  const span = (list) => {
    const r = list.map((x) => x.odometer).filter((n) => Number.isFinite(n))
    return r.length > 1 ? Math.max(...r) - Math.min(...r) : 0
  }
  const distance = span([...entries, ...services, ...others])
  const fuel = entries.reduce((t, e) => t + e.amount, 0)
  const service = services.reduce((t, s) => t + s.total, 0)
  const other = others.reduce((t, x) => t + x.amount, 0)
  const fuelSpan = span(entries)
  const fuelKm = fuelPerKm ?? (fuelSpan ? fuel / fuelSpan : null)
  const enough = distance >= MIN_SERVICE_KM
  const serviceKm = !services.length ? 0 : enough ? service / distance : null
  const otherKm = !others.length ? 0 : enough ? other / distance : null
  return {
    fuel: round(fuel),
    service: round(service),
    other: round(other),
    total: round(fuel + service + other),
    distance,
    kmToGo: (services.length || others.length) && !enough ? MIN_SERVICE_KM - distance : 0,
    fuelPerKm: fuelKm === null ? null : round(fuelKm),
    servicePerKm: serviceKm === null ? null : round(serviceKm),
    otherPerKm: otherKm === null ? null : round(otherKm),
    perKm: fuelKm === null || serviceKm === null || otherKm === null ? null : round(fuelKm + serviceKm + otherKm),
  }
}

export function monthlyService(services) {
  const out = new Map()
  for (const s of services) {
    const m = s.date.slice(0, 7)
    out.set(m, round((out.get(m) ?? 0) + s.total))
  }
  return out
}

// Warnings while entering a service. They don't block saving.
export function checkService(service, readings, today = new Date()) {
  const warnings = []
  const others = readings.filter((r) => r.id !== service.id)
  const before = Math.max(-Infinity, ...others.filter((r) => r.date < service.date).map((r) => r.odometer))
  const after = Math.min(Infinity, ...others.filter((r) => r.date > service.date).map((r) => r.odometer))
  if (service.odometer < before) warnings.push(`Odometer is below an earlier reading (${before} km).`)
  if (service.odometer > after) warnings.push(`Odometer is above a later reading (${after} km).`)
  const sum = itemsSum(service.items) + (Number(service.labour) || 0)
  if (sum > 0 && Math.abs(sum - service.total) > 0.5)
    warnings.push(`Parts and labour add up to ₹${round(sum)}, not the ₹${round(service.total)} total.`)
  if (service.date > isoToday(today)) warnings.push('Date is in the future.')
  if (!service.items.some((i) => i.part.trim())) warnings.push('No parts or jobs listed.')
  return warnings
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function isoToday(d) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
