<script setup>
import { computed, reactive } from 'vue'
import { isoDate } from '../lib/fuel.js'
import { state, saveExpense, deleteExpense } from '../lib/store.js'
import { EXPENSE_CATEGORIES, quickRepeats } from '../lib/expenses.js'
import { inr } from '../lib/format.js'

const props = defineProps({ expense: { type: Object, default: null } })
const emit = defineEmits(['close'])

const form = reactive(
  props.expense
    ? { ...props.expense, odometer: props.expense.odometer ?? '' }
    : { date: isoDate(), odometer: '', category: 'Supplies', description: '', amount: '', vendor: '', notes: '' },
)

const repeats = computed(() => (props.expense ? [] : quickRepeats(state.expenses)))
const descriptions = computed(() => [...new Set(state.expenses.map((x) => x.description))].sort())
const vendors = computed(() => [...new Set(state.expenses.map((x) => x.vendor).filter(Boolean))].sort())
const hint = computed(() => EXPENSE_CATEGORIES.find((c) => c.key === form.category)?.hint)
const valid = computed(() => form.date && form.description.trim() && Number(form.amount) > 0)

function repeat(r) {
  Object.assign(form, { category: r.category, description: r.description, amount: r.amount, vendor: r.vendor })
}
function save() {
  if (!valid.value) return
  saveExpense(form)
  emit('close')
}
function remove() {
  if (confirm(`Delete "${form.description}" (${inr(form.amount)}) on ${form.date}?`)) {
    deleteExpense(form.id)
    emit('close')
  }
}
</script>

<template>
  <div class="sheet-backdrop" @click.self="emit('close')">
    <form class="sheet" @submit.prevent="save">
      <header class="sheet-head">
        <h2>{{ expense ? 'Edit expense' : 'Add expense' }}</h2>
        <button type="button" class="icon-btn" aria-label="Close" @click="emit('close')">✕</button>
      </header>

      <div v-if="repeats.length" class="repeat">
        <small>Buy again</small>
        <div class="chips">
          <button v-for="(r, i) in repeats" :key="i" type="button" class="chip" @click="repeat(r)">
            {{ r.description }} · {{ inr(r.amount) }}
          </button>
        </div>
      </div>

      <div class="row">
        <label>
          Amount (₹)
          <input v-model="form.amount" type="number" inputmode="decimal" min="0.01" step="0.01" required />
        </label>
        <label>
          Category
          <select v-model="form.category">
            <option v-for="c in EXPENSE_CATEGORIES" :key="c.key" :value="c.key">{{ c.label }}</option>
          </select>
        </label>
      </div>
      <p v-if="hint" class="hint">{{ hint }}</p>
      <label>
        What
        <input v-model="form.description" list="expense-descriptions" maxlength="80" required
          placeholder="e.g. Motul chain lube 150 ml" />
        <datalist id="expense-descriptions"><option v-for="d in descriptions" :key="d" :value="d" /></datalist>
      </label>
      <div class="row">
        <label>
          Date
          <input v-model="form.date" type="date" required />
        </label>
        <label>
          Odometer <small>optional</small>
          <input v-model="form.odometer" type="number" inputmode="decimal" min="0" step="0.1" />
        </label>
      </div>
      <label>
        Shop <small>optional</small>
        <input v-model="form.vendor" list="expense-vendors" maxlength="80" placeholder="e.g. Amazon, local spares shop" />
        <datalist id="expense-vendors"><option v-for="v in vendors" :key="v" :value="v" /></datalist>
      </label>
      <label>
        Notes <small>optional</small>
        <input v-model="form.notes" maxlength="500" placeholder="e.g. policy number, invoice number" />
      </label>
      <p v-if="form.category === 'Purchase'" class="hint">The purchase price is kept out of running costs and
        shown on its own as the cost of ownership.</p>

      <div class="actions">
        <button v-if="expense" type="button" class="danger" @click="remove">Delete</button>
        <button type="submit" class="primary" :disabled="!valid">Save</button>
      </div>
    </form>
  </div>
</template>
