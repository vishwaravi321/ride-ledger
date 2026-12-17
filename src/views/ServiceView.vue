<script setup>
import { computed, ref } from 'vue'
import { state, sortedServices, parts, serviceStats, odometerNow } from '../lib/store.js'
import { inr, num, shortDate } from '../lib/format.js'

const emit = defineEmits(['edit'])
const view = ref('history')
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
        <strong>{{ odometerNow !== null ? num(odometerNow) : '–' }}</strong><small v-if="odometerNow !== null"> km</small>
      </div>
    </div>

    <div v-if="state.services.length" class="segmented view-switch">
      <button type="button" :class="{ on: view === 'history' }" @click="view = 'history'">History</button>
      <button type="button" :class="{ on: view === 'parts' }" @click="view = 'parts'">Parts</button>
    </div>

    <p v-if="!state.servicesLoaded" class="empty">Loading…</p>
    <div v-else-if="!state.services.length" class="empty">
      <p>No services logged yet.</p>
      <p>Tap <b>+</b> after a service or repair: the odometer, what was replaced or checked, and what you paid.</p>
    </div>

    <ul v-else-if="view === 'history'" class="fills">
      <li v-for="s in newestFirst" :key="s.id" @click="emit('edit', s)">
        <div class="fill-main">
          <span class="fill-date">{{ shortDate(s.date) }}</span>
          <span class="fill-odo">{{ num(s.odometer) }} km</span>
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

    <template v-else>
      <table class="table parts-table">
        <thead><tr><th>Part / job</th><th>Last done</th><th>km since</th></tr></thead>
        <tbody>
          <tr v-for="p in parts" :key="p.part">
            <td>{{ p.part }}<br /><small>{{ p.times }}×<template v-if="p.totalCost"> · {{ inr(p.totalCost) }}</template></small></td>
            <td>
              <template v-if="p.lastReplaced">replaced {{ ago(p.lastReplaced.daysSince) }}<br />
                <small>{{ num(p.lastReplaced.odometer) }} km</small></template>
              <template v-else>{{ p.last.action.toLowerCase() }} {{ ago(p.last.daysSince) }}<br />
                <small>{{ num(p.last.odometer) }} km</small></template>
            </td>
            <td>{{ num((p.lastReplaced ?? p.last).kmSince) }}</td>
          </tr>
        </tbody>
      </table>
      <p class="note">"km since" counts from the last replacement, or from the last check if it was never replaced.</p>
    </template>
  </section>
</template>
