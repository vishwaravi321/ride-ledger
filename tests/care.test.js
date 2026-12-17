import { test } from 'node:test'
import assert from 'node:assert/strict'
import { taskStatus, careList, markDone, statusText } from '../src/lib/care.js'

const today = new Date(2026, 11, 17)
const task = (name, everyKm, everyDays, lastDate = '', lastOdometer = null) => ({ id: name, name, everyKm, everyDays, lastDate, lastOdometer, history: [] })

test('never done is new', () => {
  const s = taskStatus(task('Chain', 600, 30), 9000, today)
  assert.equal(s.state, 'new')
  assert.equal(statusText(s), 'Not started yet')
})

test('km and days: whichever comes first', () => {
  const byKm = taskStatus(task('Chain', 600, 30, '2026-12-10', 8500), 9150, today)
  assert.equal(byKm.state, 'due')
  assert.equal(byKm.kmLeft, -50)
  assert.equal(byKm.daysLeft, 23)
  assert.equal(statusText(byKm), 'Due: 50 km over')

  const byDays = taskStatus(task('Chain', 600, 30, '2026-11-10', 8900), 9000, today)
  assert.equal(byDays.state, 'due')
  assert.equal(statusText(byDays), 'Due: 7 days over')
  assert.equal(byDays.dueDate, '2026-12-10')
  assert.equal(byDays.dueKm, 9500)
})

test('soon at 85% and ok below', () => {
  assert.equal(taskStatus(task('Tyres', 0, 7, '2026-12-11'), null, today).state, 'soon') // 6 of 7 days
  const ok = taskStatus(task('Oil', 1000, 14, '2026-12-15', 8800), 9000, today)
  assert.equal(ok.state, 'ok')
  assert.equal(statusText(ok), '800 km or 12 days left')
  assert.equal(statusText(taskStatus(task('Wash', 0, 14, '2026-12-16'), 9000, today)), '13 days left')
})

test('km interval without any odometer falls back to days', () => {
  const s = taskStatus(task('Chain', 600, 30, '2026-12-01', null), 9000, today)
  assert.equal(s.kmLeft, null)
  assert.equal(s.daysLeft, 14)
  assert.equal(s.state, 'ok')
})

test('list puts due first, then soon, ok, and not started last', () => {
  const l = careList([
    task('Wash', 0, 14, '2026-12-16'),
    task('Battery', 0, 90),
    task('Tyres', 0, 7, '2026-12-11'),
    task('Chain', 600, 30, '2026-12-10', 8500),
  ], 9150, today)
  assert.deepEqual(l.map((t) => t.name), ['Chain', 'Tyres', 'Wash', 'Battery'])
  assert.equal(statusText(taskStatus(task('Cable', 3000, 0, '2026-12-01', 8000), 9500, today)), '1,500 km left')
})

test('done updates last date and odometer, keeps history, ignores an older late entry', () => {
  let t = task('Chain', 600, 30, '2026-12-01', 8400)
  t = markDone(t, { date: '2026-12-17', odometer: '9150', note: ' sprayed  ' })
  assert.equal(t.lastDate, '2026-12-17')
  assert.equal(t.lastOdometer, 9150)
  assert.deepEqual(t.history.at(-1), { date: '2026-12-17', odometer: 9150, note: 'sprayed' })
  t = markDone(t, { date: '2026-12-05', odometer: 8600 })
  assert.equal(t.lastDate, '2026-12-17')
  assert.equal(t.history.length, 2)
  assert.equal(t.history[0].date, '2026-12-05')
  let many = task('Tyres', 0, 7)
  for (let d = 1; d <= 25; d++) many = markDone(many, { date: `2026-11-${String(d).padStart(2, '0')}`, odometer: '' })
  assert.equal(many.history.length, 20)
  assert.equal(many.lastOdometer, null)
})

test('decimal odometer: km left stays tidy', () => {
  const s = taskStatus(task('Chain', 600, 30, '2026-12-17', 10724), 10734.3, today)
  assert.equal(s.kmSince, 10.3)
  assert.equal(s.kmLeft, 589.7)
  assert.equal(statusText(s), '589.7 km or 30 days left')
})
