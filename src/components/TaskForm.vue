<script setup>
import { computed, reactive } from 'vue'
import { saveTask, deleteTask } from '../lib/store.js'
import { num, shortDate, km } from '../lib/format.js'

const props = defineProps({ task: { type: Object, default: null } })
const emit = defineEmits(['close'])

const form = reactive(props.task ? { ...props.task } : { name: '', everyKm: '', everyDays: '', notes: '', lastDate: '', lastOdometer: null, history: [] })
const valid = computed(() => form.name.trim() && (Number(form.everyKm) > 0 || Number(form.everyDays) > 0))
const history = computed(() => [...(form.history ?? [])].reverse())

function save() {
  if (!valid.value) return
  saveTask(form)
  emit('close')
}
function remove() {
  if (confirm(`Delete "${form.name}" and its history?`)) {
    deleteTask(form.id)
    emit('close')
  }
}
</script>

<template>
  <div class="sheet-backdrop" @click.self="emit('close')">
    <form class="sheet" @submit.prevent="save">
      <header class="sheet-head">
        <h2>{{ task ? 'Edit care task' : 'New care task' }}</h2>
        <button type="button" class="icon-btn" aria-label="Close" @click="emit('close')">✕</button>
      </header>
      <label>
        Task
        <input v-model="form.name" maxlength="60" required placeholder="e.g. Chain clean & lube" />
      </label>
      <p class="note">Remind me every… (fill one or both; whichever comes first)</p>
      <div class="row">
        <label>
          km
          <input v-model="form.everyKm" type="number" inputmode="numeric" min="0" step="50" placeholder="e.g. 600" />
        </label>
        <label>
          days
          <input v-model="form.everyDays" type="number" inputmode="numeric" min="0" step="1" placeholder="e.g. 30" />
        </label>
      </div>
      <label>
        Notes <small>optional</small>
        <input v-model="form.notes" maxlength="300" placeholder="e.g. 25 psi front / 32 psi rear" />
      </label>

      <template v-if="history.length">
        <h4>Done</h4>
        <ul class="history-list">
          <li v-for="(h, i) in history" :key="i">
            {{ shortDate(h.date) }}<template v-if="h.odometer !== null"> · {{ km(h.odometer) }} km</template>
            <small v-if="h.note"> · {{ h.note }}</small>
          </li>
        </ul>
      </template>

      <div class="actions">
        <button v-if="task" type="button" class="danger" @click="remove">Delete</button>
        <button type="submit" class="primary" :disabled="!valid">Save</button>
      </div>
    </form>
  </div>
</template>
