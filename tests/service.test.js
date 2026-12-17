import { test } from 'node:test'
import assert from 'node:assert/strict'
import { partHistory, serviceSummary, runningCost, monthlyService, checkService, currentOdometer, itemsSum } from '../src/lib/service.js'
import { servicesToCsv } from '../src/lib/csv.js'

let n = 0
const svc = (date, odometer, items, total, extra = {}) => ({
  id: `s${++n}`, date, odometer, category: 'Scheduled service', workshop: '', items, labour: 0, total, notes: '', ...extra,
})
const item = (part, action = 'Replaced', cost = 0) => ({ part, action, cost })

test('part history keeps the latest replacement and latest action separately', () => {
  const s = [
    svc('2026-03-01', 500, [item('Engine oil', 'Replaced', 450), item('Chain lube & clean', 'Cleaned')], 600),
    svc('2026-09-10', 5200, [item('engine oil ', 'Replaced', 480), item('Rear brake shoe', 'Checked')], 700),
    svc('2026-11-20', 8100, [item('Rear brake shoe', 'Replaced', 350)], 500, { category: 'Repair' }),
  ]
  const h = partHistory(s, 9000, new Date(2026, 11, 17))
  const oil = h.find((r) => r.part === 'Engine oil')
  assert.equal(oil.times, 2)
  assert.equal(oil.totalCost, 930)
  assert.equal(oil.lastReplaced.odometer, 5200)
  assert.equal(oil.lastReplaced.kmSince, 3800)
  const shoe = h.find((r) => r.part === 'Rear brake shoe')
  assert.equal(shoe.lastReplaced.date, '2026-11-20')
  assert.equal(shoe.lastReplaced.daysSince, 27)
  const chain = h.find((r) => r.part === 'Chain lube & clean')
  assert.equal(chain.lastReplaced, null)
  assert.equal(chain.last.action, 'Cleaned')
  assert.equal(h[0].part, 'Rear brake shoe')
})

test('summary by category, repair share and last scheduled service', () => {
  const s = [
    svc('2026-03-01', 500, [item('Engine oil')], 600),
    svc('2026-11-20', 8100, [item('Clutch cable')], 400, { category: 'Repair' }),
    svc('2025-12-01', 100, [item('Washing', 'Cleaned')], 100, { category: 'Other' }),
  ]
  const sum = serviceSummary(s, new Date(2026, 11, 17))
  assert.equal(sum.total, 1100)
  assert.equal(sum.thisYear, 1000)
  assert.deepEqual(sum.byCategory, { 'Scheduled service': 600, Repair: 400, Other: 100 })
  assert.equal(sum.repairShare, 0.364)
  assert.equal(sum.lastService.odometer, 500)
})

test('running cost adds fuel per km and service per km, each over its own distance', () => {
  const fills = [{ odometer: 8000, amount: 1260 }, { odometer: 8400, amount: 1166 }]
  const services = [svc('2026-09-12', 5100, [], 950), svc('2026-12-10', 8420, [], 2900)]
  // Service history starts 2,900 km before fuel logging: it must not dilute fuel cost.
  assert.deepEqual(runningCost(fills, services, 1166 / 400), {
    fuel: 2426, service: 3850, other: 0, total: 6276, distance: 3320, kmToGo: 0, fuelPerKm: 2.92, servicePerKm: 1.16, otherPerKm: 0, perKm: 4.07,
  })
  // A fresh service with 11 km of history: no per-km figure yet.
  const fresh = runningCost([{ odometer: 10735, amount: 1226.59 }], [svc('2026-12-17', 10724, [], 6385.75)], null)
  assert.equal(fresh.servicePerKm, null)
  assert.equal(fresh.perKm, null)
  assert.equal(fresh.kmToGo, 989)
  // Without full-tank mileage, fuel per km falls back to spend over the fuel span.
  assert.equal(runningCost(fills, [], null).perKm, 6.07)
  assert.equal(runningCost([], services, null).perKm, null)
  assert.equal(runningCost(fills, [], null).servicePerKm, 0)
  assert.equal(currentOdometer(fills, services), 8420)
  assert.equal(currentOdometer([], []), null)
})

test('monthly service totals', () => {
  const m = monthlyService([svc('2026-12-01', 1, [], 500), svc('2026-12-20', 2, [], 250.5), svc('2026-11-01', 0, [], 100)])
  assert.equal(m.get('2026-12'), 750.5)
  assert.equal(m.get('2026-11'), 100)
})

test('service checks', () => {
  const readings = [{ id: 'f1', date: '2026-12-01', odometer: 3000 }, { id: 'f2', date: '2026-12-20', odometer: 3500 }]
  const ok = { id: 'x', date: '2026-12-10', odometer: 3200, items: [item('Engine oil', 'Replaced', 450)], labour: 150, total: 600 }
  assert.deepEqual(checkService(ok, readings, new Date(2026, 11, 17)), [])
  const bad = { id: 'x', date: '2026-12-25', odometer: 2900, items: [item('', 'Replaced', 100)], labour: 0, total: 600 }
  const w = checkService(bad, readings, new Date(2026, 11, 17))
  assert.equal(w.length, 4)
  assert.equal(itemsSum([{ cost: '100' }, { cost: '' }, { cost: 50 }]), 150)
})

test('service csv: one row per visit, parts joined', () => {
  const csv = servicesToCsv([svc('2026-12-01', 3000, [item('Engine oil', 'Replaced', 450), item('Chain lube & clean', 'Cleaned', 0)], 600, { workshop: 'RE Service, Anna Nagar', labour: 150 })])
  const [header, row] = csv.trim().split('\n')
  assert.equal(header, 'date,odometer,category,workshop,parts,labour,total,notes')
  assert.equal(row, '2026-12-01,3000,Scheduled service,"RE Service, Anna Nagar",Engine oil (Replaced) ₹450; Chain lube & clean (Cleaned),150,600,')
})
