<script setup>
import { computed } from 'vue'
import { state, sortedExpenses } from '../lib/store.js'
import { expenseTotals, categoryLabel, categoryGroup } from '../lib/expenses.js'
import { isoDate } from '../lib/fuel.js'
import { inr, km, shortDate } from '../lib/format.js'

const emit = defineEmits(['edit'])

const today = isoDate()
const month = computed(() => expenseTotals(state.expenses, today.slice(0, 7)))
const year = computed(() => expenseTotals(state.expenses, today.slice(0, 4)))
const allTime = computed(() => expenseTotals(state.expenses))
const newestFirst = computed(() => [...sortedExpenses.value].reverse())
</script>

<template>
  <section>
    <div class="cards">
      <div class="card"><span class="label">This month</span><strong>{{ inr(month.total) }}</strong></div>
      <div class="card"><span class="label">This year</span><strong>{{ inr(year.total) }}</strong></div>
      <div class="card"><span class="label">All time</span><strong>{{ inr(allTime.total) }}</strong></div>
    </div>
    <p class="note">Everything besides fuel and service visits; those have their own tabs. All of it adds up in
      Stats → Total cost.</p>

    <p v-if="!state.expensesLoaded" class="empty">Loading…</p>
    <div v-else-if="!state.expenses.length" class="empty">
      <p>No other expenses yet.</p>
      <p>Tap <b>+</b> for chain cleaner and lube, insurance, PUC, accessories, gear, parking or fines. Add the
        bike's on-road price once as <b>Purchase</b> to see the full cost of ownership.</p>
    </div>

    <template v-else>
      <template v-if="year.rows.length">
        <h3>This year by category</h3>
        <table class="table">
          <tbody>
            <tr v-for="r in year.rows" :key="r.category">
              <td>{{ categoryLabel(r.category) }}</td><td>{{ inr(r.amount) }}</td>
            </tr>
          </tbody>
        </table>
      </template>

      <ul class="fills">
        <li v-for="x in newestFirst" :key="x.id" @click="emit('edit', x)">
          <div class="fill-main">
            <span class="fill-date">{{ shortDate(x.date) }}</span>
            <span class="fill-odo">{{ x.description }}</span>
            <span class="fill-amt">{{ inr(x.amount) }}</span>
          </div>
          <div class="fill-sub">
            <span class="tag" :class="'grp-' + categoryGroup(x.category)">{{ categoryLabel(x.category) }}</span>
            <span v-if="x.vendor" class="station">{{ x.vendor }}</span>
            <span v-if="x.odometer !== null && x.odometer !== undefined" class="station">{{ km(x.odometer) }} km</span>
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>
