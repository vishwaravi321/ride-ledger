<script setup>
import { computed } from 'vue'
import ChartBox from '../components/ChartBox.vue'
import { segments, summary, months, stations, sortedEntries } from '../lib/store.js'
import { inr, num, shortDate, monthLabel } from '../lib/format.js'
import { pricePerLitre } from '../lib/fuel.js'

const recentSegments = computed(() => segments.value.slice(-20))
const recentMonths = computed(() => months.value.slice(-12))
const recentFills = computed(() => sortedEntries.value.slice(-20))
</script>

<template>
  <section>
    <div v-if="!summary.fills" class="empty"><p>Stats appear after your first fills.</p></div>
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

      <p v-if="!summary.segments" class="note">
        Mileage needs two full-tank fills. Tick "Filled to full tank" whenever you fill up to the brim.
      </p>

      <template v-if="summary.segments">
        <h3>Mileage per tank</h3>
        <ChartBox :labels="recentSegments.map((s) => shortDate(s.endDate))"
          :values="recentSegments.map((s) => +s.kmpl.toFixed(1))" unit="km/L" :average="summary.avgKmpl" />
      </template>

      <h3>Spend per month</h3>
      <ChartBox type="bar" :labels="recentMonths.map((m) => monthLabel(m.month))"
        :values="recentMonths.map((m) => m.spend)" unit="₹" />
      <table class="table">
        <thead><tr><th>Month</th><th>Spend</th><th>Litres</th><th>km</th></tr></thead>
        <tbody>
          <tr v-for="m in [...recentMonths].reverse()" :key="m.month">
            <td>{{ monthLabel(m.month) }}</td><td>{{ inr(m.spend) }}</td><td>{{ num(m.litres, 1) }}</td>
            <td>{{ num(m.distance) }}</td>
          </tr>
        </tbody>
      </table>

      <h3>Petrol price</h3>
      <ChartBox :labels="recentFills.map((e) => shortDate(e.date))"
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
  </section>
</template>
