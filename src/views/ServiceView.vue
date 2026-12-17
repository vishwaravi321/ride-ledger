<script setup>
import { computed, ref } from 'vue'
import { state, sortedServices, parts, serviceStats, odometerNow, careDue } from '../lib/store.js'
import { inr, num, shortDate, km } from '../lib/format.js'
import CareList from '../components/CareList.vue'
import TaskForm from '../components/TaskForm.vue'
import DoneForm from '../components/DoneForm.vue'

const props = defineProps({ initialView: { type: String, default: 'care' } })
const emit = defineEmits(['edit'])
const view = ref(props.initialView)
const editingTask = ref(null)
const doneTask = ref(null)

function fab() {
  if (view.value === 'care') editingTask.value = {}
  else emit('edit', {})
}
const newestFirst = computed(() => [...sortedServices.value].reverse())
const sinceService = computed(() => {
  const s = serviceStats.value.lastService
  return s && odometerNow.value !== null ? odometerNow.value - s.odometer : null
})
const ago = (days) => (days < 1 ? 'today' : days < 60 ? `${days} d ago` : `${Math.round(days / 30.4)} mo ago`)
</script>

<template>
  <section>
    <div class="cards">
      <div class="card">
        <span class="label">Since last service</span>
        <strong>{{ sinceService !== null ? num(sinceService) : '–' }}</strong><small v-if="sinceService !== null"> km</small>
      </div>
      <div class="card">
        <span class="label">Service this year</span>
        <strong>{{ inr(serviceStats.thisYear) }}</strong>
      </div>
      <div class="card">
        <span class="label">Odometer</span>
        <strong>{{ odometerNow !== null ? km(odometerNow) : '–' }}</strong><small v-if="odometerNow !== null"> km</small>
      </div>
    </div>

    <div class="segmented view-switch">
      <button type="button" :class="{ on: view === 'care' }" @click="view = 'care'">
        My care<span v-if="careDue.length" class="count">{{ careDue.length }}</span></button>
      <button type="button" :class="{ on: view === 'history' }" @click="view = 'history'">Service log</button>
      <button type="button" :class="{ on: view === 'parts' }" @click="view = 'parts'">Parts</button>
    </div>

    <CareList v-if="view === 'care'" @done="(t) => (doneTask = t)" @edit="(t) => (editingTask = t)" />

    <p v-else-if="!state.servicesLoaded" class="empty">Loading…</p>
    <div v-else-if="!state.services.length" class="empty">
      <p>No services logged yet.</p>
      <p>Tap <b>+</b> after a service or repair: the odometer, what was replaced or checked, and what you paid.</p>
    </div>

    <ul v-else-if="view === 'history'" class="fills">
      <li v-for="s in newestFirst" :key="s.id" @click="emit('edit', s)">
        <div class="fill-main">
          <span class="fill-date">{{ shortDate(s.date) }}</span>
          <span class="fill-odo">{{ km(s.odometer) }} km</span>
          <span class="fill-amt">{{ inr(s.total) }}</span>
        </div>
        <div class="fill-sub">
          <span class="tag" :class="'cat-' + s.category.split(' ')[0].toLowerCase()">{{ s.category }}</span>
          <span v-if="s.workshop" class="station">{{ s.workshop }}</span>
        </div>
        <div class="chips">
          <span v-for="(i, idx) in s.items" :key="idx" class="chip" :class="{ replaced: i.action === 'Replaced' }">
            {{ i.part }}<template v-if="i.action !== 'Replaced'"> · {{ i.action.toLowerCase() }}</template>
          </span>
        </div>
      </li>
    </ul>

    <template v-else-if="view === 'parts'">
      <table class="table parts-table">
        <thead><tr><th>Part / job</th><th>Last done</th><th>km since</th></tr></thead>
        <tbody>
          <tr v-for="p in parts" :key="p.part">
            <td>{{ p.part }}<br /><small>{{ p.times }}×<template v-if="p.totalCost"> · {{ inr(p.totalCost) }}</template></small></td>
            <td>
              <template v-if="p.lastReplaced">replaced {{ ago(p.lastReplaced.daysSince) }}<br />
                <small>{{ km(p.lastReplaced.odometer) }} km</small></template>
              <template v-else>{{ p.last.action.toLowerCase() }} {{ ago(p.last.daysSince) }}<br />
                <small>{{ km(p.last.odometer) }} km</small></template>
            </td>
            <td>{{ num((p.lastReplaced ?? p.last).kmSince) }}</td>
          </tr>
        </tbody>
      </table>
      <p class="note">"km since" counts from the last replacement, or from the last check if it was never replaced.</p>
    </template>

    <button v-if="view !== 'care' || state.tasks.length" class="fab" :aria-label="view === 'care' ? 'Add care task' : 'Log service'" @click="fab">+</button>
    <TaskForm v-if="editingTask" :task="editingTask.id ? editingTask : null" @close="editingTask = null" />
    <DoneForm v-if="doneTask" :task="doneTask" @close="doneTask = null" />
  </section>
</template>
