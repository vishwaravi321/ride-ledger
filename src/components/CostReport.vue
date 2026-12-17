<script setup>
import { computed, ref } from 'vue'
import ChartBox from './ChartBox.vue'
import { costs, vehicle } from '../lib/store.js'
import { expensesToCsv } from '../lib/csv.js'
import { isoDate } from '../lib/fuel.js'
import { inr, num, shortDate, monthLabel, km } from '../lib/format.js'

const r = costs
const CAT_COLORS = { Fuel: '--accent', Parts: '--service', Consumables: '--c-consumables', Labour: '--c-labour', Other: '--muted' }
const slices = computed(() => Object.entries(r.value.byCategory).filter(([, v]) => v > 0))
const pct = (v) => (r.value.total ? Math.round((v / r.value.total) * 100) : 0)
const showAll = ref(false)
const lines = computed(() => {
  const all = [...r.value.lines].sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount)
  return showAll.value ? all : all.slice(0, 15)
})

function downloadCsv() {
  const url = URL.createObjectURL(new Blob([expensesToCsv(r.value.lines)], { type: 'text/csv' }))
  Object.assign(document.createElement('a'), { href: url, download: `ride-ledger-${isoDate()}-expenses.csv` }).click()
  URL.revokeObjectURL(url)
}
function print() {
  showAll.value = true
  setTimeout(() => window.print(), 100)
}
</script>

<template>
  <div v-if="!r.lines.length" class="empty"><p>Costs appear once you log a fill or a service.</p></div>
  <div v-else class="report">
    <div class="print-only report-title">
      <h2>{{ vehicle?.name }}: ownership cost report</h2>
      <p>{{ shortDate(r.firstDate) }} to {{ shortDate(r.lastDate) }} · generated {{ shortDate(isoDate()) }}</p>
    </div>

    <div class="hero">
      <span class="label">Total recorded spend</span>
      <strong>{{ inr(r.total) }}</strong>
      <small>{{ shortDate(r.firstDate) }} to {{ shortDate(r.lastDate) }} · {{ r.months }} months ·
        {{ km(r.minOdometer) }} to {{ km(r.maxOdometer) }} km</small>
    </div>

    <div class="cards">
      <div class="card"><span class="label">Fuel</span><strong>{{ inr(r.fuel) }}</strong></div>
      <div class="card"><span class="label">Service</span><strong>{{ inr(r.service) }}</strong></div>
      <div class="card"><span class="label">Per month</span><strong>{{ inr(r.perMonth) }}</strong></div>
    </div>

    <div v-if="r.estimate" class="panel estimate">
      <p><b>Including fuel before logging: about {{ inr(r.estimatedTotal) }}</b>
        <span v-if="r.estimatedPerKm"> · {{ inr(r.estimatedPerKm, 2) }}/km since new</span></p>
      <p class="note">Fuel is logged from {{ num(r.estimate.km) }} km. The {{ num(r.estimate.km) }} km before that
        would have used about {{ num(r.estimate.litres) }} L, roughly {{ inr(r.estimate.fuel) }} at
        {{ inr(r.estimate.pricePerLitre, 2) }}/L and {{ r.estimate.kmpl }} km/L
        <template v-if="r.estimate.kmplAssumed">(a typical figure until your own mileage is measured)</template>
        <template v-else>(your measured mileage)</template>. This is an estimate, not part of the recorded total.</p>
    </div>

    <h3>Where the money went</h3>
    <ChartBox type="doughnut" :labels="slices.map(([k]) => k)" :values="slices.map(([, v]) => v)"
      :colors="slices.map(([k]) => CAT_COLORS[k])" unit="₹" :height="190" />
    <table class="table">
      <thead><tr><th>Category</th><th>Amount</th><th>Share</th></tr></thead>
      <tbody>
        <tr v-for="[k, v] in slices" :key="k">
          <td><span class="swatch" :style="{ background: `var(${CAT_COLORS[k]})` }" />{{ k }}</td>
          <td>{{ inr(v, 2) }}</td><td>{{ pct(v) }}%</td>
        </tr>
        <tr class="sum"><td>Total</td><td>{{ inr(r.total, 2) }}</td><td>100%</td></tr>
      </tbody>
    </table>
    <p class="note">Parts are things fitted to the bike; consumables are oil top-ups, lubes, cleaners and polish;
      labour includes service charges, washing, polishing and pickup.</p>

    <h3>Spend over time</h3>
    <ChartBox type="line" :labels="r.monthly.map((m) => monthLabel(m.month))" :values="[]" unit="₹"
      :series="[{ label: 'Fuel', values: r.monthly.map((m) => m.cumFuel), color: '--accent' },
                { label: 'Service', values: r.monthly.map((m) => m.cumService), color: '--service' }]" />
    <p class="note">Running total since the first record. Steps are service visits.</p>

    <template v-if="r.years.length">
      <h3>By year</h3>
      <table class="table">
        <thead><tr><th>Year</th><th>Fuel</th><th>Service</th><th>Total</th></tr></thead>
        <tbody>
          <tr v-for="y in r.years" :key="y.year">
            <td>{{ y.year }}</td><td>{{ y.fuel ? inr(y.fuel) : '–' }}</td><td>{{ y.service ? inr(y.service) : '–' }}</td>
            <td>{{ inr(y.total) }}</td>
          </tr>
        </tbody>
      </table>
    </template>

    <template v-if="r.visits.length">
      <h3>Service visits</h3>
      <table class="table">
        <thead><tr><th>Date</th><th>km</th><th>Paid</th><th>km since last</th><th>₹/km</th></tr></thead>
        <tbody>
          <tr v-for="v in r.visits" :key="v.date + v.odometer">
            <td>{{ shortDate(v.date) }}<br /><small>{{ v.workshop || v.category }}</small></td>
            <td>{{ km(v.odometer) }}</td><td>{{ inr(v.total) }}</td>
            <td>{{ v.kmSincePrev !== null ? num(v.kmSincePrev) : '–' }}</td>
            <td>{{ v.perKm !== null ? num(v.perKm, 2) : '–' }}</td>
          </tr>
        </tbody>
      </table>
      <p class="note">₹/km = what a visit cost over the km ridden since the one before.</p>
    </template>

    <template v-if="r.top.length">
      <h3>Biggest service expenses</h3>
      <table class="table">
        <tbody>
          <tr v-for="(l, i) in r.top" :key="i">
            <td>{{ l.description }}<br /><small>{{ shortDate(l.date) }} · {{ l.category }}</small></td>
            <td>{{ inr(l.amount, 2) }}</td>
          </tr>
        </tbody>
      </table>
    </template>

    <h3>Every expense</h3>
    <table class="table lines">
      <thead><tr><th>Date</th><th>What</th><th>Amount</th></tr></thead>
      <tbody>
        <tr v-for="(l, i) in lines" :key="i">
          <td>{{ shortDate(l.date) }}<br /><small>{{ km(l.odometer) }} km</small></td>
          <td>{{ l.description }}<br /><small>{{ l.category }}</small></td>
          <td>{{ inr(l.amount, 2) }}</td>
        </tr>
      </tbody>
    </table>
    <button v-if="r.lines.length > 15 && !showAll" type="button" class="add-item no-print" @click="showAll = true">
      Show all {{ r.lines.length }} lines
    </button>

    <div class="actions wrap no-print">
      <button type="button" @click="downloadCsv">Download CSV</button>
      <button type="button" @click="print">Print / save PDF</button>
    </div>
  </div>
</template>
