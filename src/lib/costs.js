// Ownership cost report: every rupee recorded against the bike, fuel and service, as flat
// expense lines plus the summaries built from them. Pure functions, unit tested.

import { sortServices } from './service.js'
import { EXPENSE_KEYS, categoryGroup } from './expenses.js'

// Service lines split into parts, consumables and labour; other expenses keep their own category.
export const COST_CATEGORIES = ['Fuel', 'Parts', 'Consumables', 'Labour', ...EXPENSE_KEYS.filter((k) => k !== 'Other' && k !== 'Purchase'), 'Other']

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
// group: fuel | service | running (other running costs) | extras (accessories, gear) | purchase
export function expenseLines(entries, services, expenses = []) {
  const lines = []
  for (const e of entries) {
    lines.push({
      date: e.date, odometer: e.odometer, source: 'Fuel', category: 'Fuel', group: 'fuel',
      description: `${round(e.litres)} L${e.station ? ' at ' + e.station : ''}${e.fullTank ? '' : ' (partial)'}`,
      amount: round(e.amount),
    })
  }
  for (const s of services) {
    const base = { date: s.date, odometer: s.odometer, source: 'Service', group: 'service', visit: s.category, workshop: s.workshop || '' }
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
  for (const x of expenses) {
    lines.push({
      date: x.date, odometer: Number.isFinite(x.odometer) ? x.odometer : null, source: 'Expense',
      category: x.category, group: categoryGroup(x.category),
      description: x.description, amount: round(x.amount), workshop: x.vendor || '',
    })
  }
  return lines.sort((a, b) => a.date.localeCompare(b.date) || (a.odometer ?? 0) - (b.odometer ?? 0) || b.amount - a.amount)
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

const bucket = (l) => (l.group === 'fuel' ? 'fuel' : l.group === 'service' ? 'service' : 'other')

// fuelStats: { avgKmpl, avgPricePerLitre } from the fuel summary, for the estimate.
// Totals leave out the purchase price: it is shown on its own, in the cost of ownership.
export function costReport(entries, services, fuelStats = {}, expenses = []) {
  const all = expenseLines(entries, services, expenses)
  const lines = all.filter((l) => l.group !== 'purchase')
  const purchase = round(all.filter((l) => l.group === 'purchase').reduce((t, l) => t + l.amount, 0))
  const sumOf = (pred) => round(lines.filter(pred).reduce((t, l) => t + l.amount, 0))
  const total = sumOf(() => true)
  const fuel = sumOf((l) => l.group === 'fuel')
  const service = sumOf((l) => l.group === 'service')
  const runningOther = sumOf((l) => l.group === 'running')
  const extras = sumOf((l) => l.group === 'extras')
  const running = round(fuel + service + runningOther)

  const byCategory = Object.fromEntries(COST_CATEGORIES.map((c) => [c, 0]))
  for (const l of lines) byCategory[l.category] = (byCategory[l.category] ?? 0) + l.amount
  for (const c in byCategory) byCategory[c] = round(byCategory[c])

  const readings = [...entries, ...services, ...expenses].map((r) => r.odometer).filter(Number.isFinite)
  const firstDate = lines[0]?.date ?? null
  const lastDate = lines.at(-1)?.date ?? null
  const minOdo = readings.length ? Math.min(...readings) : null
  const maxOdo = readings.length ? Math.max(...readings) : null
  const months = firstDate ? monthsBetween(firstDate, lastDate) : 0

  // Per year
  const years = new Map()
  for (const l of lines) {
    const y = l.date.slice(0, 4)
    const row = years.get(y) ?? { year: y, fuel: 0, service: 0, other: 0, total: 0 }
    row[bucket(l)] += l.amount
    row.total += l.amount
    years.set(y, row)
  }

  // Per month, with running totals, covering every month from the first record
  const monthMap = new Map()
  for (const l of lines) {
    const m = l.date.slice(0, 7)
    const row = monthMap.get(m) ?? { fuel: 0, service: 0, other: 0 }
    row[bucket(l)] += l.amount
    monthMap.set(m, row)
  }
  const cum = { fuel: 0, service: 0, other: 0 }
  const monthly = firstDate
    ? monthList(firstDate, lastDate).map((m) => {
        const r = monthMap.get(m) ?? { fuel: 0, service: 0, other: 0 }
        for (const k in cum) cum[k] += r[k]
        return {
          month: m, fuel: round(r.fuel), service: round(r.service), other: round(r.other),
          cumFuel: round(cum.fuel), cumService: round(cum.service), cumOther: round(cum.other),
          cumTotal: round(cum.fuel + cum.service + cum.other),
        }
      })
    : []

  // Service visits with the distance and cost since the previous one
  const visits = sortServices(services).map((s, i, list) => {
    const prev = list[i - 1]
    const km = prev ? round(s.odometer - prev.odometer, 1) : null
    return { date: s.date, odometer: s.odometer, category: s.category, workshop: s.workshop || '', total: round(s.total), kmSincePrev: km, perKm: km ? round(s.total / km) : null }
  })

  const top = lines.filter((l) => l.group !== 'fuel').sort((a, b) => b.amount - a.amount).slice(0, 8)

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
    lines: all,
    total,
    fuel,
    service,
    runningOther,
    running,
    extras,
    purchase,
    ownership: round(total + purchase),
    byCategory,
    firstDate,
    lastDate,
    months,
    perMonth: months ? round(total / months) : null,
    minOdometer: minOdo,
    maxOdometer: maxOdo,
    distance,
    years: [...years.values()].map((y) => ({ year: y.year, fuel: round(y.fuel), service: round(y.service), other: round(y.other), total: round(y.total) })),
    monthly,
    visits,
    top,
    estimate,
    estimatedTotal: estimate ? round(total + estimate.fuel) : total,
    // Running cost per km since new, with the estimated fuel: accessories, gear and purchase left out.
    estimatedPerKm: estimate && maxOdo ? round((running + estimate.fuel) / maxOdo) : null,
  }
}
