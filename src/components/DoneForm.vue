<script setup>
import { reactive } from 'vue'
import { isoDate } from '../lib/fuel.js'
import { completeTask, odometerNow } from '../lib/store.js'

const props = defineProps({ task: { type: Object, required: true } })
const emit = defineEmits(['close'])

// The odometer is optional: day-based tasks like tyre pressure don't need it.
const form = reactive({ date: isoDate(), odometer: odometerNow.value ?? '', note: '' })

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
