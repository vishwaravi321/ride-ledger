<script setup>
import { computed } from 'vue'
import { ref } from 'vue'
import ChartBox from '../components/ChartBox.vue'
import CostReport from '../components/CostReport.vue'
import { segments, summary, months, stations, sortedEntries, state, running, serviceStats } from '../lib/store.js'
import { monthlyService } from '../lib/service.js'
import { inr, num, shortDate, monthLabel } from '../lib/format.js'
import { pricePerLitre } from '../lib/fuel.js'

const view = ref('costs')
const recentSegments = computed(() => segments.value.slice(-20))
// Fuel months merged with service months, so a month with only a service still shows.
const recentMonths = computed(() => {
  const svc = monthlyService(state.services)
  const rows = new Map(months.value.map((m) => [m.month, { ...m, service: 0 }]))
  for (const [m, v] of svc) rows.set(m, { ...(rows.get(m) ?? { month: m, spend: 0, litres: 0, distance: 0 }), service: v })
  return [...rows.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-12)
})
const recentFills = computed(() => sortedEntries.value.slice(-20))
</script>

<template>
  <section>
    <div class="segmented view-switch no-print">
      <button type="button" :class="{ on: view === 'costs' }" @click="view = 'costs'">Total cost</button>
      <button type="button" :class="{ on: view === 'fuel' }" @click="view = 'fuel'">Fuel &amp; running</button>
    </div>
    <CostReport v-if="view === 'costs'" />
    <template v-else>
    <div v-if="!summary.fills && !state.services.length" class="empty"><p>Stats appear after your first fills.</p></div>
    <template v-else>
      <div class="cards">
        <div class="card"><span class="label">Average mileage</span>
          <strong>{{ summary.avgKmpl ?? '–' }}</strong><small v-if="summary.avgKmpl"> km/L</small></div>
        <div class="card"><span class="label">Best / worst</span>
          <strong>{{ summary.bestKmpl ?? '–' }}</strong><small v-if="summary.bestKmpl"> / {{ summary.worstKmpl }}</small></div>
        <div class="card"><span class="label">Cost per km</span>
          <strong>{{ summary.costPerKm !== null ? inr(summary.costPerKm, 2) : '–' }}</strong></div>
        <div class="card"><span class="label">Avg price</span>
          <strong>{{ inr(summary.avgPricePerLitre, 2) }}</strong><small>/L</small></div>
        <div class="card"><span class="label">Total spend</span><strong>{{ inr(summary.totalSpend) }}</strong></div>
        <div class="card"><span class="label">Distance tracked</span>
          <strong>{{ num(summary.distanceTracked) }}</strong><small> km</small></div>
      </div>

      <h3>Running cost</h3>
      <div class="cards">
        <div class="card"><span class="label">All-in per km</span>
          <strong>{{ running.perKm !== null ? inr(running.perKm, 2) : '–' }}</strong></div>
        <div class="card"><span class="label">Fuel per km</span>
          <strong>{{ running.fuelPerKm !== null ? inr(running.fuelPerKm, 2) : '–' }}</strong></div>
        <div class="card"><span class="label">Service per km</span>
          <strong>{{ running.servicePerKm !== null ? inr(running.servicePerKm, 2) : '–' }}</strong></div>
      </div>
      <p v-if="serviceStats.visits" class="note">
        Spent {{ inr(running.fuel) }} on fuel and {{ inr(running.service) }} on service:
        {{ inr(serviceStats.byCategory['Scheduled service']) }} scheduled, {{ inr(serviceStats.byCategory.Repair) }} repairs,
        {{ inr(serviceStats.byCategory.Other) }} other<template v-if="serviceStats.repairShare !== null">
        ({{ Math.round(serviceStats.repairShare * 100) }}% repairs)</template>. Service per km is over the
        {{ num(running.distance) }} km on record.
      </p>
      <p v-if="running.other" class="note">Other running costs (supplies, insurance, documents, wash, fines):
        {{ inr(running.other) }}<template v-if="running.otherPerKm !== null">, {{ inr(running.otherPerKm, 2) }}/km,
        included in all-in</template>. Accessories, gear and the purchase price are left out.</p>
      <p v-if="running.kmToGo" class="note">Service and all-in per km appear after 1,000 km of history
        ({{ num(running.kmToGo) }} km to go): one bill over a few km would give a meaningless figure.</p>

      <p v-if="!summary.segments" class="note">
        Mileage needs two full-tank fills. Tick "Filled to full tank" whenever you fill up to the brim.
      </p>

      <template v-if="summary.segments > 1">
        <h3>Mileage per tank</h3>
        <ChartBox :labels="recentSegments.map((s) => shortDate(s.endDate))"
          :values="recentSegments.map((s) => +s.kmpl.toFixed(1))" unit="km/L" :average="summary.avgKmpl" />
      </template>

      <h3>Spend per month</h3>
      <ChartBox type="bar" :labels="recentMonths.map((m) => monthLabel(m.month))" :values="[]" unit="₹"
        :series="[{ label: 'Fuel', values: recentMonths.map((m) => m.spend), color: '--accent' },
                  { label: 'Service', values: recentMonths.map((m) => m.service), color: '--service' }]" />
      <table class="table">
        <thead><tr><th>Month</th><th>Fuel</th><th>Service</th><th>Litres</th><th>km</th></tr></thead>
        <tbody>
          <tr v-for="m in [...recentMonths].reverse()" :key="m.month">
            <td>{{ monthLabel(m.month) }}</td><td>{{ m.spend ? inr(m.spend) : '–' }}</td><td>{{ m.service ? inr(m.service) : '–' }}</td>
            <td>{{ m.litres ? num(m.litres, 1) : '–' }}</td><td>{{ m.distance ? num(m.distance) : '–' }}</td>
          </tr>
        </tbody>
      </table>

      <h3 v-if="summary.fills">Petrol price</h3>
      <ChartBox v-if="summary.fills" :labels="recentFills.map((e) => shortDate(e.date))"
        :values="recentFills.map((e) => +pricePerLitre(e).toFixed(2))" unit="₹/L" />

      <template v-if="stations.length > 1 || (stations.length && stations[0].station !== 'Not noted')">
        <h3>Mileage by petrol pump</h3>
        <table class="table">
          <thead><tr><th>Pump</th><th>km/L</th><th>₹/km</th><th>Tanks</th></tr></thead>
          <tbody>
            <tr v-for="s in stations" :key="s.station">
              <td>{{ s.station }}</td><td>{{ num(s.kmpl, 1) }}</td><td>{{ num(s.costPerKm, 2) }}</td><td>{{ s.segments }}</td>
            </tr>
          </tbody>
        </table>
        <p class="note">Each tank counts towards the pump where it was filled to full.</p>
      </template>
    </template>
    </template>
  </section>
</template>
