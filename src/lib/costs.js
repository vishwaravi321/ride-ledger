// Ownership cost report: every rupee recorded against the bike, fuel and service, as flat
// expense lines plus the summaries built from them. Pure functions, unit tested.

import { sortServices } from './service.js'

export const COST_CATEGORIES = ['Fuel', 'Parts', 'Consumables', 'Labour', 'Other']

// Lubes, cleaners, top-ups and polish: used up during a service rather than fitted.
const CONSUMABLE = /lube|clean|grease|sealant|dresser|polish|cleanser|shiner|wash|top.?up/i

// When there's no measured mileage yet, the fuel estimate falls back to this typical figure.
export const ASSUMED_KMPL = 35

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d

export function itemCategory(item) {
  if (item.action === 'Topped up' || item.action === 'Cleaned' || CONSUMABLE.test(item.part)) return 'Consumables'
  return 'Parts'
}

// One line per rupee spent. Service lines add up to each visit's total: a total typed in by hand
// that differs from parts + labour leaves an "Other" line with the difference.
export function expenseLines(entries, services) {
  const lines = []
  for (const e of entries) {
    lines.push({
      date: e.date, odometer: e.odometer, source: 'Fuel', category: 'Fuel',
      description: `${round(e.litres)} L${e.station ? ' at ' + e.station : ''}${e.fullTank ? '' : ' (partial)'}`,
      amount: round(e.amount),
    })
  }
  for (const s of services) {
    const base = { date: s.date, odometer: s.odometer, source: 'Service', visit: s.category, workshop: s.workshop || '' }
    let sum = 0
    for (const i of s.items ?? []) {
      const cost = Number(i.cost) || 0
      if (!cost) continue
      sum += cost
      lines.push({ ...base, category: itemCategory(i), description: `${i.part} (${i.action.toLowerCase()})`, amount: round(cost) })
    }
    if (s.labour) {
      sum += s.labour
      lines.push({ ...base, category: 'Labour', description: `Labour${s.workshop ? ', ' + s.workshop : ''}`, amount: round(s.labour) })
    }
    const rest = round(s.total - sum)
    if (Math.abs(rest) >= 0.01) lines.push({ ...base, category: 'Other', description: 'Not itemised', amount: rest })
  }
  return lines.sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer || b.amount - a.amount)
}

function monthsBetween(fromIso, toIso) {
  const [fy, fm] = fromIso.split('-').map(Number)
  const [ty, tm] = toIso.split('-').map(Number)
  return (ty - fy) * 12 + (tm - fm) + 1
}

function monthList(fromIso, toIso) {
  const out = []
  let [y, m] = fromIso.split('-').map(Number)
  const [ty, tm] = toIso.split('-').map(Number)
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    if (++m > 12) { m = 1; y++ }
  }
  return out
}

// fuelStats: { avgKmpl, avgPricePerLitre } from the fuel summary, for the estimate.
export function costReport(entries, services, fuelStats = {}) {
  const lines = expenseLines(entries, services)
  const total = round(lines.reduce((t, l) => t + l.amount, 0))
  const byCategory = Object.fromEntries(COST_CATEGORIES.map((c) => [c, 0]))
  for (const l of lines) byCategory[l.category] += l.amount
  for (const c of COST_CATEGORIES) byCategory[c] = round(byCategory[c])

  const readings = [...entries, ...services].map((r) => r.odometer).filter(Number.isFinite)
  const firstDate = lines[0]?.date ?? null
  const lastDate = lines.at(-1)?.date ?? null
  const minOdo = readings.length ? Math.min(...readings) : null
  const maxOdo = readings.length ? Math.max(...readings) : null
  const months = firstDate ? monthsBetween(firstDate, lastDate) : 0

  // Per year
  const years = new Map()
  for (const l of lines) {
    const y = l.date.slice(0, 4)
    const row = years.get(y) ?? { year: y, fuel: 0, service: 0, total: 0 }
    row[l.source === 'Fuel' ? 'fuel' : 'service'] += l.amount
    row.total += l.amount
    years.set(y, row)
  }

  // Per month, with running totals, covering every month from the first record
  const monthMap = new Map()
  for (const l of lines) {
    const m = l.date.slice(0, 7)
    const row = monthMap.get(m) ?? { fuel: 0, service: 0 }
    row[l.source === 'Fuel' ? 'fuel' : 'service'] += l.amount
    monthMap.set(m, row)
  }
  let runFuel = 0
  let runService = 0
  const monthly = firstDate
    ? monthList(firstDate, lastDate).map((m) => {
        const r = monthMap.get(m) ?? { fuel: 0, service: 0 }
        runFuel += r.fuel
        runService += r.service
        return { month: m, fuel: round(r.fuel), service: round(r.service), cumFuel: round(runFuel), cumService: round(runService), cumTotal: round(runFuel + runService) }
      })
    : []

  // Service visits with the distance and cost since the previous one
  const visits = sortServices(services).map((s, i, all) => {
    const prev = all[i - 1]
    const km = prev ? round(s.odometer - prev.odometer, 1) : null
    return { date: s.date, odometer: s.odometer, category: s.category, workshop: s.workshop || '', total: round(s.total), kmSincePrev: km, perKm: km ? round(s.total / km) : null }
  })

  const top = lines.filter((l) => l.source === 'Service').sort((a, b) => b.amount - a.amount).slice(0, 8)

  // Estimate for the km ridden before fuel logging began (the bike started at 0 km).
  const fuelOdos = entries.map((e) => e.odometer).filter(Number.isFinite)
  const unloggedKm = fuelOdos.length ? Math.min(...fuelOdos) : maxOdo ?? 0
  const kmpl = fuelStats.avgKmpl ?? ASSUMED_KMPL
  const price = fuelStats.avgPricePerLitre ?? null
  const estimate =
    unloggedKm > 0 && price
      ? {
          km: unloggedKm,
          kmpl,
          kmplAssumed: fuelStats.avgKmpl == null,
          pricePerLitre: price,
          litres: round(unloggedKm / kmpl, 1),
          fuel: Math.round(((unloggedKm / kmpl) * price) / 10) * 10,
        }
      : null

  const distance = minOdo !== null ? round(maxOdo - minOdo, 1) : 0
  return {
    lines,
    total,
    fuel: round(byCategory.Fuel),
    service: round(total - byCategory.Fuel),
    byCategory,
    firstDate,
    lastDate,
    months,
    perMonth: months ? round(total / months) : null,
    minOdometer: minOdo,
    maxOdometer: maxOdo,
    distance,
    years: [...years.values()].map((y) => ({ ...y, fuel: round(y.fuel), service: round(y.service), total: round(y.total) })),
    monthly,
    visits,
    top,
    estimate,
    estimatedTotal: estimate ? round(total + estimate.fuel) : total,
    // Lifetime per km including the estimated fuel, over every km since new.
    estimatedPerKm: estimate && maxOdo ? round((total + estimate.fuel) / maxOdo) : null,
  }
}
