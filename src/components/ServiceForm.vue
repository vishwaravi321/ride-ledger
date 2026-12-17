<script setup>
import { computed, reactive, ref } from 'vue'
import { isoDate } from '../lib/fuel.js'
import { ACTIONS, CATEGORIES, COMMON_PARTS, checkService, itemsSum } from '../lib/service.js'
import { state, odometerNow, saveService, deleteService } from '../lib/store.js'
import { inr } from '../lib/format.js'

const props = defineProps({ service: { type: Object, default: null } })
const emit = defineEmits(['close'])

const blankItem = () => ({ part: '', action: 'Replaced', cost: '' })
const lastWorkshop = [...state.services].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.workshop ?? ''

const form = reactive(
  props.service
    ? { ...props.service, items: props.service.items.map((i) => ({ ...i, cost: i.cost || '' })), labour: props.service.labour || '', total: props.service.total }
    : { date: isoDate(), odometer: '', category: 'Scheduled service', workshop: lastWorkshop, items: [blankItem()], labour: '', total: '', notes: '' },
)
// Total follows parts + labour until it's typed in by hand.
const totalTouched = ref(!!props.service)
const sum = computed(() => itemsSum(form.items) + (Number(form.labour) || 0))
const total = computed(() => (totalTouched.value && form.total !== '' ? Number(form.total) : sum.value))

const partOptions = computed(() => {
  const used = state.services.flatMap((s) => s.items.map((i) => i.part))
  return [...new Set([...used, ...COMMON_PARTS])]
})
const workshops = computed(() => [...new Set(state.services.map((s) => s.workshop).filter(Boolean))].sort())

const asService = computed(() => ({
  ...form,
  odometer: Number(form.odometer),
  labour: Number(form.labour) || 0,
  total: total.value,
  items: form.items.map((i) => ({ ...i, cost: Number(i.cost) || 0 })),
}))
const filled = computed(() => form.date && form.odometer !== '' && total.value >= 0)
const warnings = computed(() => {
  if (form.odometer === '') return []
  const readings = [...state.entries, ...state.services]
  return checkService(asService.value, readings)
})

function addItem() {
  form.items.push(blankItem())
}
function removeItem(i) {
  form.items.splice(i, 1)
  if (!form.items.length) form.items.push(blankItem())
}
function onTotal(ev) {
  totalTouched.value = ev.target.value !== ''
  form.total = ev.target.value
}

function save() {
  if (!filled.value) return
  saveService(asService.value)
  emit('close')
}
function remove() {
  if (confirm(`Delete the service on ${form.date} at ${form.odometer} km?`)) {
    deleteService(form.id)
    emit('close')
  }
}
</script>

<template>
  <div class="sheet-backdrop" @click.self="emit('close')">
    <form class="sheet" @submit.prevent="save">
      <header class="sheet-head">
        <h2>{{ service ? 'Edit service' : 'Log service' }}</h2>
        <button type="button" class="icon-btn" aria-label="Close" @click="emit('close')">✕</button>
      </header>

      <div class="row">
        <label>
          Odometer (km)
          <input v-model="form.odometer" type="number" inputmode="decimal" min="0" step="0.1" required
            :placeholder="odometerNow !== null ? `last: ${odometerNow}` : ''" />
        </label>
        <label>
          Date
          <input v-model="form.date" type="date" required />
        </label>
      </div>
      <div class="segmented" role="radiogroup" aria-label="Type">
        <button v-for="c in CATEGORIES" :key="c" type="button" role="radio" :aria-checked="form.category === c"
          :class="{ on: form.category === c }" @click="form.category = c">{{ c }}</button>
      </div>

      <h4>Parts and work</h4>
      <datalist id="parts"><option v-for="p in partOptions" :key="p" :value="p" /></datalist>
      <div v-for="(item, i) in form.items" :key="i" class="item-row">
        <input v-model="item.part" list="parts" maxlength="60" placeholder="e.g. Rear brake shoe" aria-label="Part or job" />
        <select v-model="item.action" aria-label="What was done">
          <option v-for="a in ACTIONS" :key="a">{{ a }}</option>
        </select>
        <input v-model="item.cost" type="number" inputmode="decimal" min="0" step="1" placeholder="₹" aria-label="Cost" />
        <button type="button" class="icon-btn" aria-label="Remove" @click="removeItem(i)">✕</button>
      </div>
      <button type="button" class="add-item" @click="addItem">+ Add part or job</button>

      <div class="row">
        <label>
          Labour (₹) <small>optional</small>
          <input v-model="form.labour" type="number" inputmode="decimal" min="0" step="1" />
        </label>
        <label>
          Total paid (₹)
          <input :value="totalTouched ? form.total : sum || ''" type="number" inputmode="decimal" min="0" step="1"
            :placeholder="inr(sum)" @input="onTotal" />
        </label>
      </div>

      <label>
        Workshop <small>optional</small>
        <input v-model="form.workshop" list="workshops" maxlength="80" placeholder="e.g. RE service centre / DIY" />
        <datalist id="workshops"><option v-for="w in workshops" :key="w" :value="w" /></datalist>
      </label>
      <label>
        Notes <small>optional</small>
        <input v-model="form.notes" maxlength="500" placeholder="invoice no., what the mechanic said…" />
      </label>

      <ul class="warnings" v-if="warnings.length">
        <li v-for="w in warnings" :key="w">{{ w }}</li>
      </ul>

      <div class="actions">
        <button v-if="service" type="button" class="danger" @click="remove">Delete</button>
        <button type="submit" class="primary" :disabled="!filled">Save</button>
      </div>
    </form>
  </div>
</template>
