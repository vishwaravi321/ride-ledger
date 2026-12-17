<script setup>
import { reactive } from 'vue'
import { isoDate } from '../lib/fuel.js'
import { completeTask, odometerNow } from '../lib/store.js'
import { EXPENSE_CATEGORIES, careCategory } from '../lib/expenses.js'

const props = defineProps({ task: { type: Object, required: true } })
const emit = defineEmits(['close'])

// The odometer is optional: day-based tasks like tyre pressure or insurance don't need it.
const form = reactive({
  date: isoDate(),
  odometer: props.task.everyKm > 0 ? odometerNow.value ?? '' : '',
  note: '',
  amount: '',
  category: careCategory(props.task.name),
})

function save() {
  completeTask(props.task, form)
  emit('close')
}
</script>

<template>
  <div class="sheet-backdrop" @click.self="emit('close')">
    <form class="sheet" @submit.prevent="save">
      <header class="sheet-head">
        <h2>{{ task.name }}</h2>
        <button type="button" class="icon-btn" aria-label="Close" @click="emit('close')">✕</button>
      </header>
      <div class="row">
        <label>
          Done on
          <input v-model="form.date" type="date" required />
        </label>
        <label>
          Odometer (km) <small v-if="!task.everyKm">optional</small>
          <input v-model="form.odometer" type="number" inputmode="decimal" min="0" step="0.1" :required="task.everyKm > 0" />
        </label>
      </div>
      <p v-if="task.everyKm > 0" class="hint">Update the reading if the bike shows more than {{ odometerNow ?? 0 }} km.</p>
      <div class="row">
        <label>
          Cost (₹) <small>if you paid</small>
          <input v-model="form.amount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" />
        </label>
        <label v-if="Number(form.amount) > 0">
          Logged as
          <select v-model="form.category">
            <option v-for="c in EXPENSE_CATEGORIES.filter((c) => c.key !== 'Purchase')" :key="c.key" :value="c.key">{{ c.label }}</option>
          </select>
        </label>
      </div>
      <p v-if="Number(form.amount) > 0" class="hint">Saved as an expense too, e.g. a new can of lube or the
        insurance premium.</p>
      <label>
        Note <small>optional</small>
        <input v-model="form.note" maxlength="200" placeholder="e.g. used Motul chain lube" />
      </label>
      <div class="actions">
        <button type="submit" class="primary">Mark done</button>
      </div>
    </form>
  </div>
</template>
