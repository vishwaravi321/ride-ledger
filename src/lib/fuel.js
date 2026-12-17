// Fuel maths. Pure functions, no Vue or Firebase, so they can be unit tested.
//
// Entry shape:
//   { id, date: 'YYYY-MM-DD', odometer, litres, amount, fullTank, missedPrevious,
//     station, fuelType, notes }
//
// Mileage uses the full-to-full method. A segment runs from one full-tank fill to the
// next. Its fuel is every litre added after the opening fill, up to and including the
// closing fill, so partial top-ups are counted. If a fill is marked missedPrevious, the
// chain breaks: a fill went unlogged, so the distance before it can't be trusted.

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d

export function sortEntries(entries) {
  return [...entries].sort(
    (a, b) => a.odometer - b.odometer || a.date.localeCompare(b.date) || (a.createdAt ?? 0) - (b.createdAt ?? 0),
  )
}

export function pricePerLitre(e) {
  return e.litres > 0 ? e.amount / e.litres : null
}

export function computeSegments(entries) {
  const segments = []
  let anchor = null
  let litres = 0
  let amount = 0
  let fills = 0
  for (const e of sortEntries(entries)) {
    if (e.missedPrevious) anchor = null
    if (anchor === null) {
      if (e.fullTank) {
        anchor = e
        litres = amount = fills = 0
      }
      continue
    }
    litres += e.litres
    amount += e.amount
    fills += 1
    if (e.fullTank) {
      const distance = e.odometer - anchor.odometer
      if (distance > 0 && litres > 0) {
        segments.push({
          startId: anchor.id,
          endId: e.id,
          startDate: anchor.date,
          endDate: e.date,
          startOdometer: anchor.odometer,
          endOdometer: e.odometer,
          distance: round(distance, 1),
          litres,
          amount,
          fills,
          kmpl: distance / litres,
          costPerKm: amount / distance,
          // The fuel burned in this segment mostly came from the opening fill.
          station: anchor.station || '',
          fuelType: anchor.fuelType || '',
        })
      }
      anchor = e
      litres = amount = fills = 0
    }
  }
  return segments
}

// Mileage keyed by the id of the closing fill, for showing km/L next to each fill.
export function kmplByEntry(segments) {
  return Object.fromEntries(segments.map((s) => [s.endId, s.kmpl]))
}

export function summarize(entries, segments, today = new Date()) {
  const sorted = sortEntries(entries)
  const totalSpend = sum(sorted, (e) => e.amount)
  const totalLitres = sum(sorted, (e) => e.litres)
  const segKm = sum(segments, (s) => s.distance)
  const segLitres = sum(segments, (s) => s.litres)
  const segAmount = sum(segments, (s) => s.amount)
  const month = isoMonth(today)
  const kmpls = segments.map((s) => s.kmpl)

  const last = segments.at(-1)
  const previous = segments.slice(0, -1)
  const prevAvg = previous.length ? sum(previous, (s) => s.distance) / sum(previous, (s) => s.litres) : null
  // Flag a drop only when there are at least two earlier segments to compare against.
  const drop =
    last && previous.length >= 2 && last.kmpl < prevAvg * 0.85
      ? { last: round(last.kmpl), average: round(prevAvg), percent: Math.round((1 - last.kmpl / prevAvg) * 100) }
      : null

  return {
    fills: sorted.length,
    totalSpend: round(totalSpend),
    totalLitres: round(totalLitres),
    avgPricePerLitre: totalLitres ? round(totalSpend / totalLitres) : null,
    distanceTracked: sorted.length > 1 ? sorted.at(-1).odometer - sorted[0].odometer : 0,
    lastOdometer: sorted.at(-1)?.odometer ?? null,
    avgKmpl: segLitres ? round(segKm / segLitres) : null,
    lastKmpl: last ? round(last.kmpl) : null,
    bestKmpl: kmpls.length ? round(Math.max(...kmpls)) : null,
    worstKmpl: kmpls.length ? round(Math.min(...kmpls)) : null,
    costPerKm: segKm ? round(segAmount / segKm) : null,
    monthSpend: round(sum(sorted.filter((e) => e.date.startsWith(month)), (e) => e.amount)),
    segments: segments.length,
    drop,
  }
}

// Spend, litres and distance per calendar month. The distance between two consecutive
// fills counts towards the month of the later fill.
export function monthly(entries) {
  const out = new Map()
  let prev = null
  for (const e of sortEntries(entries)) {
    const m = e.date.slice(0, 7)
    if (!out.has(m)) out.set(m, { month: m, spend: 0, litres: 0, fills: 0, distance: 0 })
    const row = out.get(m)
    row.spend += e.amount
    row.litres += e.litres
    row.fills += 1
    if (prev) row.distance += e.odometer - prev.odometer
    prev = e
  }
  return [...out.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((r) => ({ ...r, spend: round(r.spend), litres: round(r.litres), costPerKm: r.distance ? round(r.spend / r.distance) : null }))
}

export function byStation(segments) {
  const out = new Map()
  for (const s of segments) {
    const key = s.station || 'Not noted'
    if (!out.has(key)) out.set(key, { station: key, segments: 0, distance: 0, litres: 0, amount: 0 })
    const row = out.get(key)
    row.segments += 1
    row.distance += s.distance
    row.litres += s.litres
    row.amount += s.amount
  }
  return [...out.values()]
    .map((r) => ({ ...r, kmpl: round(r.distance / r.litres), costPerKm: round(r.amount / r.distance) }))
    .sort((a, b) => b.kmpl - a.kmpl)
}

// Warnings shown while entering a fill. They don't block saving: the rider decides.
export function checkEntry(entry, entries, { tankCapacity = 13, today = new Date() } = {}) {
  const warnings = []
  const others = entries.filter((e) => e.id !== entry.id)
  const before = others.filter((e) => e.date <= entry.date)
  const after = others.filter((e) => e.date > entry.date)
  const maxBefore = Math.max(-Infinity, ...before.map((e) => e.odometer))
  const minAfter = Math.min(Infinity, ...after.map((e) => e.odometer))
  if (entry.odometer <= maxBefore) warnings.push(`Odometer is not above the earlier fill (${maxBefore} km).`)
  if (entry.odometer >= minAfter) warnings.push(`Odometer is not below a later fill (${minAfter} km).`)
  if (entry.litres > tankCapacity) warnings.push(`More litres than the ${tankCapacity} L tank holds.`)
  const ppl = pricePerLitre(entry)
  if (ppl !== null && (ppl < 70 || ppl > 160)) warnings.push(`₹${round(ppl)}/L looks unusual: check litres and amount.`)
  if (entry.date > isoDate(today)) warnings.push('Date is in the future.')
  const prev = before.length ? before.reduce((a, b) => (a.odometer > b.odometer ? a : b)) : null
  if (prev && entry.odometer - prev.odometer > tankCapacity * 60)
    warnings.push(`${round(entry.odometer - prev.odometer, 1)} km since the last fill: was a fill missed?`)
  return warnings
}

export function isoDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function isoMonth(d) {
  return isoDate(d).slice(0, 7)
}

function sum(list, fn) {
  return list.reduce((t, x) => t + fn(x), 0)
}
