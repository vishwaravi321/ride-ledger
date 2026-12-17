// App state: the signed-in user, the active vehicle and its fuel entries, kept live from
// Firestore. Writes are not awaited: offline they would wait for the network, while the
// local cache already shows them through the snapshot listeners.

import { reactive, computed } from 'vue'
import { onAuthStateChanged } from 'firebase/auth'
import { collection, doc, onSnapshot, query, setDoc, updateDoc, deleteDoc, where, writeBatch } from 'firebase/firestore'
import { auth, db } from './firebase.js'
import { computeSegments, summarize, monthly, byStation, kmplByEntry, sortEntries } from './fuel.js'
import { partHistory, serviceSummary, runningCost, currentOdometer, sortServices } from './service.js'
import { careList, markDone } from './care.js'
import { costReport } from './costs.js'
import { sortExpenses, categoryGroup, EXPENSE_KEYS } from './expenses.js'

export const DEFAULT_VEHICLE = { name: 'Bullet 350', tankCapacity: 13 }
const ACTIVE_KEY = 'ride-ledger.activeVehicle'

export const state = reactive({
  authReady: false,
  user: null,
  vehicles: [],
  vehiclesLoaded: false,
  activeVehicleId: localStorage.getItem(ACTIVE_KEY),
  entries: [],
  entriesLoaded: false,
  services: [],
  servicesLoaded: false,
  tasks: [],
  tasksLoaded: false,
  expenses: [],
  expensesLoaded: false,
  pendingWrites: false,
  online: navigator.onLine,
  error: '',
})

window.addEventListener('online', () => (state.online = true))
window.addEventListener('offline', () => (state.online = false))

export const vehicle = computed(
  () => state.vehicles.find((v) => v.id === state.activeVehicleId) ?? state.vehicles[0] ?? null,
)
export const sortedEntries = computed(() => sortEntries(state.entries))
export const segments = computed(() => computeSegments(state.entries))
export const kmplMap = computed(() => kmplByEntry(segments.value))
export const summary = computed(() => summarize(state.entries, segments.value))
export const months = computed(() => monthly(state.entries))
export const stations = computed(() => byStation(segments.value))
export const sortedServices = computed(() => sortServices(state.services))
// Latest reading from anything that records one: fills, services and care-task Dones.
export const sortedExpenses = computed(() => sortExpenses(state.expenses))
// Running expenses besides fuel and service: supplies, insurance, documents, wash...
const runningExpenses = computed(() => state.expenses.filter((x) => categoryGroup(x.category) === 'running'))
export const odometerNow = computed(() =>
  currentOdometer(
    state.entries,
    state.services,
    state.tasks.map((t) => ({ odometer: t.lastOdometer ?? NaN })),
    state.expenses.map((x) => ({ odometer: x.odometer ?? NaN })),
  ),
)
export const costs = computed(() =>
  costReport(state.entries, state.services, {
    avgKmpl: summary.value.avgKmpl,
    avgPricePerLitre: summary.value.avgPricePerLitre,
  }, state.expenses),
)
export const care = computed(() => careList(state.tasks, odometerNow.value))
export const careDue = computed(() => care.value.filter((t) => t.status.state === 'due'))
export const parts = computed(() => partHistory(state.services, odometerNow.value))
export const serviceStats = computed(() => serviceSummary(state.services))
export const running = computed(() => runningCost(state.entries, state.services, summary.value.costPerKm, runningExpenses.value))

let unsubVehicles = null
let unsubEntries = null
let unsubServices = null
let unsubTasks = null
let unsubExpenses = null
let watchedVehicleId = null

const userCol = (name) => collection(db, 'users', state.user.uid, name)

function reportError(err) {
  console.error(err)
  state.error =
    err?.code === 'permission-denied'
      ? 'Access refused: this Google account is not allowed in Ride Ledger.'
      : String(err?.message ?? err)
}

onAuthStateChanged(auth, (user) => {
  state.user = user
  state.authReady = true
  unsubVehicles?.()
  unsubEntries?.()
  unsubServices?.()
  unsubTasks?.()
  unsubExpenses?.()
  state.vehicles = []
  state.entries = []
  state.services = []
  state.tasks = []
  state.expenses = []
  state.vehiclesLoaded = state.entriesLoaded = state.servicesLoaded = state.tasksLoaded = state.expensesLoaded = false
  watchedVehicleId = null
  if (user) watchVehicles()
})

function watchVehicles() {
  unsubVehicles = onSnapshot(
    userCol('vehicles'),
    { includeMetadataChanges: true },
    (snap) => {
      state.vehicles = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      // Create the first vehicle only once the server has confirmed there are none,
      // not from an empty offline cache.
      if (!snap.docs.length && !snap.metadata.fromCache) {
        addVehicle(DEFAULT_VEHICLE)
        return
      }
      state.vehiclesLoaded = snap.docs.length > 0 || !snap.metadata.fromCache
      if (vehicle.value && vehicle.value.id !== watchedVehicleId) watchEntries(vehicle.value.id)
    },
    reportError,
  )
}

let pendingFills = false
let pendingServices = false
let pendingTasks = false
let pendingExpenses = false
const syncPending = () => (state.pendingWrites = pendingFills || pendingServices || pendingTasks || pendingExpenses)

function watchEntries(vehicleId) {
  unsubEntries?.()
  unsubServices?.()
  unsubTasks?.()
  unsubExpenses?.()
  watchedVehicleId = vehicleId
  state.entriesLoaded = state.servicesLoaded = state.tasksLoaded = state.expensesLoaded = false
  unsubExpenses = onSnapshot(
    query(userCol('expenses'), where('vehicleId', '==', vehicleId)),
    { includeMetadataChanges: true },
    (snap) => {
      state.expenses = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      pendingExpenses = snap.metadata.hasPendingWrites
      syncPending()
      state.expensesLoaded = true
    },
    reportError,
  )
  unsubTasks = onSnapshot(
    query(userCol('care_tasks'), where('vehicleId', '==', vehicleId)),
    { includeMetadataChanges: true },
    (snap) => {
      state.tasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      pendingTasks = snap.metadata.hasPendingWrites
      syncPending()
      state.tasksLoaded = true
    },
    reportError,
  )
  unsubServices = onSnapshot(
    query(userCol('services'), where('vehicleId', '==', vehicleId)),
    { includeMetadataChanges: true },
    (snap) => {
      state.services = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      pendingServices = snap.metadata.hasPendingWrites
      syncPending()
      state.servicesLoaded = true
    },
    reportError,
  )
  unsubEntries = onSnapshot(
    query(userCol('fuel_entries'), where('vehicleId', '==', vehicleId)),
    { includeMetadataChanges: true },
    (snap) => {
      state.entries = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      pendingFills = snap.metadata.hasPendingWrites
      syncPending()
      state.entriesLoaded = true
    },
    reportError,
  )
}

export function setActiveVehicle(id) {
  state.activeVehicleId = id
  localStorage.setItem(ACTIVE_KEY, id)
  watchEntries(id)
}

export function addVehicle(data) {
  const ref = doc(userCol('vehicles'))
  setDoc(ref, { name: data.name, tankCapacity: data.tankCapacity, createdAt: Date.now() }).catch(reportError)
  return ref.id
}

export function updateVehicle(id, data) {
  updateDoc(doc(userCol('vehicles'), id), { name: data.name, tankCapacity: data.tankCapacity }).catch(reportError)
}

function clean(entry) {
  return {
    vehicleId: entry.vehicleId ?? vehicle.value.id,
    date: entry.date,
    odometer: Number(entry.odometer),
    litres: Number(entry.litres),
    amount: Number(entry.amount),
    fullTank: !!entry.fullTank,
    missedPrevious: !!entry.missedPrevious,
    station: (entry.station ?? '').trim().slice(0, 80),
    fuelType: (entry.fuelType ?? '').trim().slice(0, 40),
    notes: (entry.notes ?? '').trim().slice(0, 500),
  }
}

export function saveEntry(entry) {
  const now = Date.now()
  if (entry.id) {
    updateDoc(doc(userCol('fuel_entries'), entry.id), { ...clean(entry), updatedAt: now }).catch(reportError)
    return entry.id
  }
  const ref = doc(userCol('fuel_entries'))
  setDoc(ref, { ...clean(entry), createdAt: now, updatedAt: now }).catch(reportError)
  return ref.id
}

export function deleteEntry(id) {
  deleteDoc(doc(userCol('fuel_entries'), id)).catch(reportError)
}

// Firestore batches take at most 500 writes.
export function importEntries(entries) {
  const now = Date.now()
  for (let i = 0; i < entries.length; i += 400) {
    const batch = writeBatch(db)
    for (const e of entries.slice(i, i + 400)) {
      batch.set(doc(userCol('fuel_entries')), { ...clean(e), createdAt: now, updatedAt: now })
    }
    batch.commit().catch(reportError)
  }
}

function cleanService(svc) {
  const items = (svc.items ?? [])
    .filter((i) => (i.part ?? '').trim())
    .slice(0, 30)
    .map((i) => ({ part: i.part.trim().slice(0, 60), action: String(i.action ?? 'Replaced').slice(0, 20), cost: Number(i.cost) || 0 }))
  return {
    vehicleId: svc.vehicleId ?? vehicle.value.id,
    date: svc.date,
    odometer: Number(svc.odometer),
    category: svc.category,
    workshop: (svc.workshop ?? '').trim().slice(0, 80),
    items,
    labour: Number(svc.labour) || 0,
    total: Number(svc.total) || 0,
    notes: (svc.notes ?? '').trim().slice(0, 500),
  }
}

export function saveService(svc) {
  const now = Date.now()
  if (svc.id) {
    updateDoc(doc(userCol('services'), svc.id), { ...cleanService(svc), updatedAt: now }).catch(reportError)
    return svc.id
  }
  const ref = doc(userCol('services'))
  setDoc(ref, { ...cleanService(svc), createdAt: now, updatedAt: now }).catch(reportError)
  return ref.id
}

export function deleteService(id) {
  deleteDoc(doc(userCol('services'), id)).catch(reportError)
}

function cleanTask(t) {
  return {
    vehicleId: t.vehicleId ?? vehicle.value.id,
    name: String(t.name ?? '').trim().slice(0, 60),
    everyKm: Math.max(0, Math.round(Number(t.everyKm) || 0)),
    everyDays: Math.max(0, Math.round(Number(t.everyDays) || 0)),
    lastDate: t.lastDate ?? '',
    lastOdometer: Number.isFinite(t.lastOdometer) ? t.lastOdometer : null,
    history: (t.history ?? []).slice(-20),
    notes: String(t.notes ?? '').trim().slice(0, 300),
  }
}

export function saveTask(t) {
  const now = Date.now()
  if (t.id) {
    updateDoc(doc(userCol('care_tasks'), t.id), { ...cleanTask(t), updatedAt: now }).catch(reportError)
    return t.id
  }
  const ref = doc(userCol('care_tasks'))
  setDoc(ref, { ...cleanTask(t), createdAt: now, updatedAt: now }).catch(reportError)
  return ref.id
}

export function addTasks(list) {
  const batch = writeBatch(db)
  const now = Date.now()
  for (const t of list) batch.set(doc(userCol('care_tasks')), { ...cleanTask(t), createdAt: now, updatedAt: now })
  batch.commit().catch(reportError)
}

// A Done can carry what it cost (a new can of lube, the insurance premium): that becomes an expense.
export function completeTask(task, done) {
  saveTask(markDone(task, done))
  if (Number(done.amount) > 0) {
    saveExpense({
      date: done.date,
      odometer: done.odometer,
      category: done.category,
      description: task.name,
      amount: done.amount,
      notes: done.note,
      taskId: task.id,
    })
  }
}

export function deleteTask(id) {
  deleteDoc(doc(userCol('care_tasks'), id)).catch(reportError)
}

function cleanExpense(x) {
  const odo = x.odometer === '' || x.odometer === null || x.odometer === undefined ? null : Number(x.odometer)
  return {
    vehicleId: x.vehicleId ?? vehicle.value.id,
    date: x.date,
    odometer: Number.isFinite(odo) ? odo : null,
    category: EXPENSE_KEYS.includes(x.category) ? x.category : 'Other',
    description: String(x.description ?? '').trim().slice(0, 80),
    amount: Number(x.amount) || 0,
    vendor: String(x.vendor ?? '').trim().slice(0, 80),
    notes: String(x.notes ?? '').trim().slice(0, 500),
    taskId: String(x.taskId ?? '').slice(0, 40),
  }
}

export function saveExpense(x) {
  const now = Date.now()
  if (x.id) {
    updateDoc(doc(userCol('expenses'), x.id), { ...cleanExpense(x), updatedAt: now }).catch(reportError)
    return x.id
  }
  const ref = doc(userCol('expenses'))
  setDoc(ref, { ...cleanExpense(x), createdAt: now, updatedAt: now }).catch(reportError)
  return ref.id
}

export function deleteExpense(id) {
  deleteDoc(doc(userCol('expenses'), id)).catch(reportError)
}
