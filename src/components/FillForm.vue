<script setup>
import { computed, reactive } from 'vue'
import { checkEntry, isoDate, pricePerLitre } from '../lib/fuel.js'
import { state, vehicle, sortedEntries, saveEntry, deleteEntry } from '../lib/store.js'

const props = defineProps({ entry: { type: Object, default: null } })
const emit = defineEmits(['close'])

const last = sortedEntries.value.at(-1)
const form = reactive(
  props.entry
    ? { ...props.entry }
    : {
        date: isoDate(),
        odometer: '',
        litres: '',
        amount: '',
        fullTank: true,
        missedPrevious: false,
        station: last?.station ?? '',
        fuelType: last?.fuelType || 'Normal',
        notes: '',
      },
)

const stations = computed(() => [...new Set(state.entries.map((e) => e.station).filter(Boolean))].sort())
const filled = computed(() => form.date && form.odometer !== '' && Number(form.litres) > 0 && form.amount !== '')
const asEntry = computed(() => ({
  ...form,
  odometer: Number(form.odometer),
  litres: Number(form.litres),
  amount: Number(form.amount),
}))
const ppl = computed(() => (Number(form.litres) > 0 && form.amount !== '' ? pricePerLitre(asEntry.value) : null))
const warnings = computed(() =>
  filled.value ? checkEntry(asEntry.value, state.entries, { tankCapacity: vehicle.value?.tankCapacity ?? 13 }) : [],
)

function save() {
  if (!filled.value) return
  saveEntry(asEntry.value)
  emit('close')
}

function remove() {
  if (confirm(`Delete the fill on ${form.date} at ${form.odometer} km?`)) {
    deleteEntry(form.id)
    emit('close')
  }
}
</script>

<template>
  <div class="sheet-backdrop" @click.self="emit('close')">
    <form class="sheet" @submit.prevent="save">
      <header class="sheet-head">
        <h2>{{ entry ? 'Edit fill' : 'Add fill' }}</h2>
        <button type="button" class="icon-btn" aria-label="Close" @click="emit('close')">✕</button>
      </header>

      <label>
        Odometer (km)
        <input v-model="form.odometer" type="number" inputmode="decimal" min="0" step="0.1" required
          :placeholder="last ? `last: ${last.odometer}` : 'reading on the bike'" autofocus />
      </label>
      <div class="row">
        <label>
          Litres
          <input v-model="form.litres" type="number" inputmode="decimal" min="0.01" step="0.01" required />
        </label>
        <label>
          Amount (₹)
          <input v-model="form.amount" type="number" inputmode="decimal" min="0" step="0.01" required />
        </label>
      </div>
      <p class="hint" v-if="ppl">₹{{ ppl.toFixed(2) }} per litre</p>

      <label class="check">
        <input v-model="form.fullTank" type="checkbox" />
        <span>Filled to full tank <small>needed to work out mileage</small></span>
      </label>
      <label class="check">
        <input v-model="form.missedPrevious" type="checkbox" />
        <span>I missed logging a fill before this one</span>
      </label>

      <div class="row">
        <label>
          Date
          <input v-model="form.date" type="date" required />
        </label>
        <label>
          Fuel
          <select v-model="form.fuelType">
            <option>Normal</option>
            <option>Premium</option>
          </select>
        </label>
      </div>
      <label>
        Petrol pump <small>optional</small>
        <input v-model="form.station" list="stations" maxlength="80" placeholder="e.g. HP, Anna Nagar" />
        <datalist id="stations"><option v-for="s in stations" :key="s" :value="s" /></datalist>
      </label>
      <label>
        Notes <small>optional</small>
        <input v-model="form.notes" maxlength="500" />
      </label>

      <ul class="warnings" v-if="warnings.length">
        <li v-for="w in warnings" :key="w">{{ w }}</li>
      </ul>

      <div class="actions">
        <button v-if="entry" type="button" class="danger" @click="remove">Delete</button>
        <button type="submit" class="primary" :disabled="!filled">Save</button>
      </div>
    </form>
  </div>
</template>
