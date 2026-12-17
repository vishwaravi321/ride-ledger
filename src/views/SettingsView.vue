<script setup>
import { ref, watch } from 'vue'
import { state, vehicle, sortedEntries, sortedServices, sortedExpenses, costs, updateVehicle, importEntries } from '../lib/store.js'
import { logOut } from '../lib/firebase.js'
import { toCsv, fromCsv, COLUMNS, servicesToCsv, expensesToCsv } from '../lib/csv.js'
import { isoDate } from '../lib/fuel.js'

const name = ref('')
const tank = ref(13)
watch(vehicle, (v) => { if (v) { name.value = v.name; tank.value = v.tankCapacity } }, { immediate: true })

const saved = ref(false)
function saveVehicle() {
  if (!name.value.trim() || !(Number(tank.value) > 0)) return
  updateVehicle(vehicle.value.id, { name: name.value.trim(), tankCapacity: Number(tank.value) })
  saved.value = true
  setTimeout(() => (saved.value = false), 1500)
}

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  URL.revokeObjectURL(url)
}
const stamp = () => `ride-ledger-${isoDate()}`
const exportCsv = () => download(`${stamp()}-fuel.csv`, toCsv(sortedEntries.value), 'text/csv')
const exportServiceCsv = () => download(`${stamp()}-service.csv`, servicesToCsv(sortedServices.value), 'text/csv')
const exportAllCsv = () => download(`${stamp()}-all-expenses.csv`, expensesToCsv(costs.value.lines), 'text/csv')
const exportJson = () =>
  download(
    `${stamp()}.json`,
    JSON.stringify({ vehicle: vehicle.value, entries: sortedEntries.value, services: sortedServices.value, expenses: sortedExpenses.value, careTasks: state.tasks }, null, 2),
    'application/json',
  )

const importMsg = ref('')
async function onImport(ev) {
  const file = ev.target.files[0]
  ev.target.value = ''
  if (!file) return
  const { entries, errors } = fromCsv(await file.text())
  // Skip rows already logged at the same odometer reading, so importing twice is harmless.
  const known = new Set(state.entries.map((e) => e.odometer))
  const fresh = entries.filter((e) => !known.has(e.odometer))
  const dupes = entries.length - fresh.length
  if (fresh.length && !confirm(`Import ${fresh.length} fill(s)?${dupes ? ` ${dupes} already logged will be skipped.` : ''}`)) return
  if (fresh.length) importEntries(fresh)
  importMsg.value = [`Imported ${fresh.length}.`, dupes ? `Skipped ${dupes} already logged.` : '', ...errors].filter(Boolean).join(' ')
}

const copied = ref(false)
async function copyUid() {
  await navigator.clipboard.writeText(state.user.uid)
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}
</script>

<template>
  <section class="settings">
    <h3>Bike</h3>
    <form v-if="vehicle" class="panel" @submit.prevent="saveVehicle">
      <label>Name <input v-model="name" maxlength="60" required /></label>
      <label>Tank capacity (L) <input v-model="tank" type="number" min="1" step="0.1" required /></label>
      <button class="primary" type="submit">{{ saved ? 'Saved' : 'Save' }}</button>
    </form>

    <h3>Your data</h3>
    <div class="panel">
      <p class="note">{{ state.entries.length }} fill(s), {{ state.services.length }} service(s), {{ state.expenses.length }} other expense(s). Export a copy now and then:
        it's your backup outside Firebase.</p>
      <div class="actions wrap">
        <button type="button" @click="exportCsv">Fuel CSV</button>
        <button type="button" @click="exportServiceCsv">Service CSV</button>
        <button type="button" @click="exportAllCsv">All expenses CSV</button>
        <button type="button" @click="exportJson">Export JSON</button>
      </div>
      <label class="file-btn">
        Import fuel CSV
        <input type="file" accept=".csv,text/csv" @change="onImport" />
      </label>
      <p class="note">Columns: <code>{{ COLUMNS.join(', ') }}</code>. Only date, odometer, litres and amount are required;
        dates as YYYY-MM-DD.</p>
      <p v-if="importMsg" class="hint">{{ importMsg }}</p>
    </div>

    <h3>Account</h3>
    <div class="panel">
      <p>{{ state.user.displayName }}<br /><small>{{ state.user.email }}</small></p>
      <p class="note">User ID: <code>{{ state.user.uid }}</code>
        <button type="button" class="link" @click="copyUid">{{ copied ? 'copied' : 'copy' }}</button></p>
      <button type="button" class="danger" @click="logOut">Sign out</button>
    </div>
  </section>
</template>
