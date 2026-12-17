import { test } from 'node:test'
import assert from 'node:assert/strict'
import { quickRepeats, expenseTotals, careCategory, categoryGroup } from '../src/lib/expenses.js'
import { costReport, expenseLines } from '../src/lib/costs.js'
import { runningCost } from '../src/lib/service.js'

const x = (date, category, description, amount, extra = {}) => ({ date, category, description, amount, vendor: '', odometer: null, ...extra })
const expenses = [
  x('2025-03-10', 'Purchase', 'Bullet 350 on-road', 215000),
  x('2026-03-01', 'Insurance', 'Insurance renewal', 2800),
  x('2026-12-18', 'Supplies', 'Chain lube', 450, { vendor: 'Amazon', odometer: 10750 }),
  x('2026-12-18', 'Supplies', 'Chain cleaner', 380, { vendor: 'Amazon' }),
  x('2026-12-20', 'Accessories', 'Phone mount', 900),
  x('2027-01-05', 'Supplies', 'chain lube', 470),
]
const services = [{ date: '2026-04-09', odometer: 8060, category: 'Scheduled service', workshop: 'RE', items: [], labour: 0, total: 2000 }]
const entries = [{ date: '2026-12-17', odometer: 10734.3, litres: 11.37, amount: 1226.59, fullTank: true, station: 'Bpcl' }]

test('groups and care categories', () => {
  assert.equal(categoryGroup('Insurance'), 'running')
  assert.equal(categoryGroup('Riding gear'), 'extras')
  assert.equal(categoryGroup('Purchase'), 'purchase')
  assert.equal(careCategory('Insurance renewal'), 'Insurance')
  assert.equal(careCategory('PUC renewal'), 'Tax & documents')
  assert.equal(careCategory('Chain clean & lube'), 'Supplies')
  assert.equal(careCategory('Wash & clean'), 'Wash & parking')
})

test('quick repeats: newest first, one per item, no purchase', () => {
  const r = quickRepeats(expenses)
  assert.deepEqual(r.map((q) => q.description), ['chain lube', 'Phone mount', 'Chain cleaner', 'Insurance renewal'])
  assert.equal(r[0].amount, 470)
})

test('totals by period leave out the purchase', () => {
  assert.equal(expenseTotals(expenses).total, 2800 + 450 + 380 + 900 + 470)
  const dec = expenseTotals(expenses, '2026-12')
  assert.equal(dec.total, 1730)
  assert.deepEqual(dec.rows[0], { category: 'Accessories', amount: 900 })
})

test('report: running, extras, purchase and ownership', () => {
  const r = costReport(entries, services, {}, expenses)
  assert.equal(r.fuel, 1226.59)
  assert.equal(r.service, 2000)
  assert.equal(r.runningOther, 2800 + 450 + 380 + 470)
  assert.equal(r.extras, 900)
  assert.equal(r.running, 1226.59 + 2000 + 4100)
  assert.equal(r.total, r.running + 900)
  assert.equal(r.purchase, 215000)
  assert.equal(r.ownership, r.total + 215000)
  assert.equal(r.firstDate, '2026-03-01', 'the span starts at the first running record, not the purchase')
  assert.equal(r.byCategory.Supplies, 1300)
  assert.equal(r.byCategory.Purchase, undefined)
  assert.ok(r.lines.some((l) => l.category === 'Purchase'), 'the purchase is still an expense line')
  assert.equal(r.monthly.at(-1).cumTotal, r.total)
  assert.deepEqual(r.years.map((y) => [y.year, y.other]), [['2026', 4530], ['2027', 470]])
  assert.equal(r.maxOdometer, 10750)
  assert.equal(r.top[0].description, 'Insurance renewal')
})

test('expense lines without odometer sort and export cleanly', () => {
  const lines = expenseLines([], [], expenses)
  assert.equal(lines.length, 6)
  assert.equal(lines[0].odometer, null)
  assert.equal(lines.find((l) => l.description === 'Chain lube').workshop, 'Amazon')
})

test('running cost: other running expenses get their own per km', () => {
  const svc = [{ odometer: 8000, total: 2000 }, { odometer: 9000, total: 0 }]
  const r = runningCost([], svc, 3.1, [{ amount: 500, odometer: null }])
  assert.equal(r.distance, 1000)
  assert.equal(r.otherPerKm, 0.5)
  assert.equal(r.perKm, 3.1 + 2 + 0.5)
  assert.equal(runningCost([], svc, 3.1).otherPerKm, 0)
})
