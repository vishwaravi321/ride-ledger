<script setup>
import { computed } from 'vue'
import { state, sortedEntries, kmplMap, summary, careDue } from '../lib/store.js'
import { pricePerLitre } from '../lib/fuel.js'
import { inr, num, shortDate, km } from '../lib/format.js'

const emit = defineEmits(['edit', 'care'])
const newestFirst = computed(() => [...sortedEntries.value].reverse())
</script>

<template>
  <section>
    <div class="cards">
      <div class="card">
        <span class="label">Last mileage</span>
        <strong>{{ summary.lastKmpl ?? '–' }}</strong><small v-if="summary.lastKmpl"> km/L</small>
      </div>
      <div class="card">
        <span class="label">Cost per km</span>
        <strong>{{ summary.costPerKm !== null ? inr(summary.costPerKm, 2) : '–' }}</strong>
      </div>
      <div class="card">
        <span class="label">This month</span>
        <strong>{{ inr(summary.monthSpend) }}</strong>
      </div>
    </div>

    <button v-if="careDue.length" type="button" class="care-alert" @click="emit('care')">
      <b>{{ careDue.length }} care task{{ careDue.length > 1 ? 's' : '' }} due:</b>
      {{ careDue.map((t) => t.name).join(', ') }} <span aria-hidden="true">›</span>
    </button>

    <p v-if="summary.drop" class="alert">
      Mileage dropped {{ summary.drop.percent }}%: {{ summary.drop.last }} km/L against your
      {{ summary.drop.average }} km/L average. Check tyre pressure and the chain.
    </p>

    <p v-if="!state.entriesLoaded" class="empty">Loading…</p>
    <div v-else-if="!newestFirst.length" class="empty">
      <p>No fills yet.</p>
      <p>Tap <b>+</b> at the pump: odometer, litres and amount. Fill to full tank when you can, since mileage is
        worked out from one full tank to the next.</p>
    </div>

    <ul v-else class="fills">
      <li v-for="e in newestFirst" :key="e.id" @click="emit('edit', e)">
        <div class="fill-main">
          <span class="fill-date">{{ shortDate(e.date) }}</span>
          <span class="fill-odo">{{ km(e.odometer) }} km</span>
          <span class="fill-amt">{{ inr(e.amount) }}</span>
        </div>
        <div class="fill-sub">
          <span>{{ num(e.litres, 2) }} L · {{ inr(pricePerLitre(e), 2) }}/L</span>
          <span v-if="!e.fullTank" class="tag">partial</span>
          <span v-if="e.missedPrevious" class="tag">after a missed fill</span>
          <span v-if="e.station" class="station">{{ e.station }}</span>
          <span v-if="kmplMap[e.id]" class="kmpl">{{ num(kmplMap[e.id], 1) }} km/L</span>
        </div>
      </li>
    </ul>
  </section>
</template>
