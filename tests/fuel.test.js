import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeSegments, summarize, monthly, byStation, checkEntry, kmplByEntry } from '../src/lib/fuel.js'
import { toCsv, fromCsv } from '../src/lib/csv.js'

let n = 0
const fill = (date, odometer, litres, amount, extra = {}) => ({
  id: `e${++n}`,
  date,
  odometer,
  litres,
  amount,
  fullTank: true,
  missedPrevious: false,
  station: '',
  fuelType: '',
  notes: '',
  ...extra,
})

test('full to full gives km/L and cost per km', () => {
  const s = computeSegments([fill('2026-12-01', 1000, 10, 1050), fill('2026-12-08', 1350, 10, 1060)])
  assert.equal(s.length, 1)
  assert.equal(s[0].distance, 350)
  assert.equal(s[0].kmpl, 35)
  assert.equal(s[0].costPerKm, 1060 / 350)
})

test('partial top-ups count towards the next full fill', () => {
  const s = computeSegments([
    fill('2026-12-01', 1000, 10, 1000),
    fill('2026-12-04', 1150, 3, 300, { fullTank: false }),
    fill('2026-12-08', 1400, 7, 700),
  ])
  assert.equal(s.length, 1)
  assert.equal(s[0].litres, 10)
  assert.equal(s[0].kmpl, 40)
  assert.equal(s[0].fills, 2)
})

test('fills before the first full tank are ignored', () => {
  const s = computeSegments([fill('2026-12-01', 900, 2, 200, { fullTank: false }), fill('2026-12-02', 1000, 11, 1100), fill('2026-12-09', 1330, 11, 1100)])
  assert.equal(s.length, 1)
  assert.equal(s[0].startOdometer, 1000)
  assert.equal(s[0].kmpl, 30)
})

test('missed previous fill breaks the chain', () => {
  const s = computeSegments([
    fill('2026-12-01', 1000, 10, 1000),
    fill('2026-12-15', 1700, 10, 1000, { missedPrevious: true }),
    fill('2026-12-22', 2050, 10, 1000),
  ])
  assert.equal(s.length, 1)
  assert.equal(s[0].startOdometer, 1700)
})

test('entries are ordered by odometer, not by input order', () => {
  const a = fill('2026-12-08', 1350, 10, 1000)
  const b = fill('2026-12-01', 1000, 10, 1000)
  const s = computeSegments([a, b])
  assert.equal(s[0].kmpl, 35)
  assert.deepEqual(kmplByEntry(s), { [a.id]: 35 })
})

test('summary averages by total km over total litres and flags a drop', () => {
  const e = [
    fill('2026-11-01', 0, 10, 1000),
    fill('2026-11-08', 400, 10, 1000),
    fill('2026-11-15', 800, 10, 1000),
    fill('2026-12-01', 1100, 10, 1000),
  ]
  const s = computeSegments(e)
  const sum = summarize(e, s, new Date(2026, 11, 17))
  assert.equal(sum.avgKmpl, 36.67)
  assert.equal(sum.lastKmpl, 30)
  assert.equal(sum.monthSpend, 1000)
  assert.equal(sum.costPerKm, 2.73)
  assert.deepEqual(sum.drop, { last: 30, average: 40, percent: 25 })
})

test('no drop flagged with too little history', () => {
  const e = [fill('2026-11-01', 0, 10, 1000), fill('2026-11-08', 400, 10, 1000), fill('2026-11-15', 600, 10, 1000)]
  assert.equal(summarize(e, computeSegments(e)).drop, null)
})

test('monthly totals and distance', () => {
  const m = monthly([fill('2026-11-28', 1000, 10, 1000), fill('2026-12-03', 1300, 9, 950), fill('2026-12-10', 1600, 9, 960)])
  assert.equal(m.length, 2)
  assert.deepEqual(m[1], { month: '2026-12', spend: 1910, litres: 18, fills: 2, distance: 600, costPerKm: 3.18 })
})

test('mileage by station uses the opening fill', () => {
  const s = computeSegments([
    fill('2026-12-01', 0, 10, 1000, { station: 'HP Anna Nagar' }),
    fill('2026-12-08', 400, 10, 1000, { station: 'IOCL' }),
    fill('2026-12-15', 750, 10, 1000, { station: 'HP Anna Nagar' }),
  ])
  const rows = byStation(s)
  assert.equal(rows[0].station, 'HP Anna Nagar')
  assert.equal(rows[0].kmpl, 40)
  assert.equal(rows[1].kmpl, 35)
})

test('entry checks', () => {
  const prior = [fill('2026-12-01', 1000, 10, 1000)]
  assert.deepEqual(checkEntry(fill('2026-12-05', 1300, 10, 1050), prior, { today: new Date(2026, 11, 17) }), [])
  const w = checkEntry(fill('2026-12-20', 900, 15, 500), prior, { today: new Date(2026, 11, 17) })
  assert.equal(w.length, 4)
})

test('csv round trip, quotes and missing optional columns', () => {
  const e = [fill('2026-12-01', 1000, 10.5, 1102.5, { station: 'HP, "Main" Rd', notes: 'line\nbreak', fullTank: false })]
  const back = fromCsv(toCsv(e))
  assert.deepEqual(back.errors, [])
  assert.equal(back.entries[0].station, 'HP, "Main" Rd')
  assert.equal(back.entries[0].notes, 'line\nbreak')
  assert.equal(back.entries[0].fullTank, false)

  const min = fromCsv('Date,Odometer,Litres,Amount\r\n2026-12-01,1000,10,1050\r\n01/12/2026,1,1,1\r\n')
  assert.equal(min.entries.length, 1)
  assert.equal(min.entries[0].fullTank, true)
  assert.equal(min.errors.length, 1)
})

test('decimal odometer readings', () => {
  const s = computeSegments([fill('2026-12-17', 10734.3, 11.37, 1226.59), fill('2026-12-26', 11105.6, 10.6, 1143.5)])
  assert.equal(s[0].distance, 371.3)
  assert.equal(Math.round(s[0].kmpl * 100) / 100, 35.03)
})
