import { test } from 'node:test'
import assert from 'node:assert/strict'
import { expenseLines, costReport, itemCategory } from '../src/lib/costs.js'
import { expensesToCsv } from '../src/lib/csv.js'

const fill = (date, odometer, litres, amount, extra = {}) => ({ date, odometer, litres, amount, fullTank: true, station: 'Bpcl', ...extra })
const svc = (date, odometer, items, labour, total, extra = {}) => ({
  date, odometer, category: 'Scheduled service', workshop: 'RE OMR', items: items.map(([part, action, cost]) => ({ part, action, cost })), labour, total, ...extra,
})

// Shaped like the real history: three services and one fill.
const services = [
  svc('2025-08-26', 4946, [['Chain lube & clean', 'Cleaned', 179.48], ['Engine oil', 'Topped up', 78], ['Rust cleaner', 'Replaced', 99.54], ['Front brake pads', 'Checked', 0]], 472, 829.02),
  svc('2026-04-09', 8060, [['Engine oil', 'Replaced', 390], ['Service kit 10K & 50K km', 'Replaced', 1089]], 698.4, 2177.4),
  svc('2026-12-17', 10724, [['Chain sprocket kit', 'Replaced', 1877], ['Vinyl dresser (polish)', 'Replaced', 37.95]], 2149.8, 4100),
]
const entries = [fill('2026-12-17', 10735, 11.37, 1226.59)]

test('item categories', () => {
  assert.equal(itemCategory({ part: 'Chain sprocket kit', action: 'Replaced' }), 'Parts')
  assert.equal(itemCategory({ part: 'Engine oil', action: 'Topped up' }), 'Consumables')
  assert.equal(itemCategory({ part: 'Rust cleaner', action: 'Replaced' }), 'Consumables')
  assert.equal(itemCategory({ part: 'Vinyl dresser (polish)', action: 'Replaced' }), 'Consumables')
  assert.equal(itemCategory({ part: 'Engine oil', action: 'Replaced' }), 'Parts')
})

test('lines add up to every total, with Other for an unitemised remainder', () => {
  const lines = expenseLines(entries, services)
  const sum = (src) => lines.filter((l) => l.source === src).reduce((t, l) => t + l.amount, 0)
  assert.equal(Math.round(sum('Service') * 100) / 100, 829.02 + 2177.4 + 4100)
  assert.equal(sum('Fuel'), 1226.59)
  const other = lines.filter((l) => l.category === 'Other')
  assert.equal(other.length, 1)
  assert.equal(other[0].amount, 35.25) // 4100 - (1877 + 37.95 + 2149.8)
  assert.ok(!lines.some((l) => l.amount === 0), 'zero-cost checks are not expense lines')
})

test('report totals, categories, span and per month', () => {
  const r = costReport(entries, services, { avgKmpl: null, avgPricePerLitre: 107.88 })
  assert.equal(r.total, 829.02 + 2177.4 + 4100 + 1226.59)
  assert.equal(r.fuel, 1226.59)
  assert.equal(r.byCategory.Labour, 3320.2)
  assert.equal(r.byCategory.Consumables, 394.97)
  assert.equal(r.firstDate, '2025-08-26')
  assert.equal(r.months, 17)
  assert.equal(r.distance, 10735 - 4946)
  assert.equal(r.monthly.length, 17)
  assert.equal(r.monthly.at(-1).cumTotal, r.total)
  assert.deepEqual(r.years.map((y) => y.year), ['2025', '2026'])
  assert.equal(r.years[0].total, 829.02)
})

test('visits carry km and cost since the previous one', () => {
  const r = costReport(entries, services)
  assert.equal(r.visits[0].kmSincePrev, null)
  assert.equal(r.visits[1].kmSincePrev, 3114)
  assert.equal(r.visits[2].perKm, Math.round((4100 / 2664) * 100) / 100)
  assert.equal(r.top[0].description, 'Labour, RE OMR')
  assert.equal(r.top[1].description, 'Chain sprocket kit (replaced)')
})

test('fuel estimate before logging: assumed mileage, then measured', () => {
  const assumed = costReport(entries, services, { avgKmpl: null, avgPricePerLitre: 107.88 }).estimate
  assert.equal(assumed.km, 10735)
  assert.equal(assumed.kmplAssumed, true)
  assert.equal(assumed.litres, 306.7)
  assert.equal(assumed.fuel, 33090) // 10735 / 35 * 107.88, to the nearest 10
  const measured = costReport(entries, services, { avgKmpl: 38, avgPricePerLitre: 107.88 }).estimate
  assert.equal(measured.kmplAssumed, false)
  assert.equal(measured.fuel, 30480)
  assert.equal(costReport([], [], {}).estimate, null)
})

test('expense csv: one flat row per line', () => {
  const csv = expensesToCsv(expenseLines(entries, services))
  const rows = csv.trim().split('\n')
  assert.equal(rows[0], 'date,odometer,source,category,description,amount,workshop')
  assert.equal(rows.length, 1 + expenseLines(entries, services).length)
  assert.ok(rows.some((r) => r.startsWith('2026-12-17,10735,Fuel,Fuel,11.37 L at Bpcl,1226.59')))
})
