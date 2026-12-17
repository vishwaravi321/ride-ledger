// App state: the signed-in user, the active vehicle and its fuel entries, kept live from
// Firestore. Writes are not awaited: offline they would wait for the network, while the
// local cache already shows them through the snapshot listeners.

import { reactive, computed } from 'vue'
import { onAuthStateChanged } from 'firebase/auth'
import { collection, doc, onSnapshot, query, setDoc, updateDoc, deleteDoc, where, writeBatch } from 'firebase/firestore'
import { auth, db } from './firebase.js'
import { computeSegments, summarize, monthly, byStation, kmplByEntry, sortEntries } from './fuel.js'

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

let unsubVehicles = null
let unsubEntries = null
let watchedVehicleId = null

const userCol = (name) => collection(db, 'users', state.user.uid, name)

function reportError(err) {
  console.error(err)
  state.error =
    err?.code === 'permission-denied'
      ? 'Firestore refused access. Are the security rules deployed?'
      : String(err?.message ?? err)
}

onAuthStateChanged(auth, (user) => {
  state.user = user
  state.authReady = true
  unsubVehicles?.()
  unsubEntries?.()
  state.vehicles = []
  state.entries = []
  state.vehiclesLoaded = state.entriesLoaded = false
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

function watchEntries(vehicleId) {
  unsubEntries?.()
  watchedVehicleId = vehicleId
  state.entriesLoaded = false
  unsubEntries = onSnapshot(
    query(userCol('fuel_entries'), where('vehicleId', '==', vehicleId)),
    { includeMetadataChanges: true },
    (snap) => {
      state.entries = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      state.pendingWrites = snap.metadata.hasPendingWrites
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
