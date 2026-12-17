<script setup>
import { computed, ref } from 'vue'
import { state, care, addTasks } from '../lib/store.js'
import { SUGGESTED_TASKS, statusText } from '../lib/care.js'
import { shortDate, num, km } from '../lib/format.js'

const emit = defineEmits(['done', 'edit'])

const picked = ref(SUGGESTED_TASKS.map((t) => t.name))
const existing = computed(() => new Set(state.tasks.map((t) => t.name.toLowerCase())))
const suggestions = computed(() => SUGGESTED_TASKS.filter((t) => !existing.value.has(t.name.toLowerCase())))
const showSuggest = ref(false)

function addPicked() {
  addTasks(suggestions.value.filter((t) => picked.value.includes(t.name)).map((t) => ({ ...t, lastDate: '', lastOdometer: null, history: [] })))
  showSuggest.value = false
}

const every = (t) =>
  [t.everyKm ? `${num(t.everyKm)} km` : '', t.everyDays ? `${t.everyDays} days` : ''].filter(Boolean).join(' / ')
const barWidth = (s) => `${Math.min(100, Math.round(s.progress * 100))}%`
</script>

<template>
  <div>
    <p v-if="!state.tasksLoaded" class="empty">Loading…</p>

    <div v-else-if="!state.tasks.length || showSuggest" class="panel suggest">
      <p v-if="!state.tasks.length"><b>Your own maintenance between services.</b><br />
        <small>Pick the checks you do yourself. Each has a km and/or days interval you can change later.</small></p>
      <label v-for="t in suggestions" :key="t.name" class="check">
        <input v-model="picked" type="checkbox" :value="t.name" />
        <span>{{ t.name }} <small>every {{ every(t) }}</small></span>
      </label>
      <div class="actions">
        <button v-if="!state.tasks.length" type="button" class="link" @click="emit('edit', {})">Add your own</button>
        <button v-if="state.tasks.length" type="button" @click="showSuggest = false">Cancel</button>
        <button type="button" class="primary" :disabled="!picked.length" @click="addPicked">Add selected</button>
      </div>
    </div>

    <template v-if="state.tasks.length">
      <ul class="care">
        <li v-for="t in care" :key="t.id" :class="'st-' + t.status.state">
          <div class="care-main" @click="emit('edit', t)">
            <div class="care-name">{{ t.name }}</div>
            <div class="care-status">{{ statusText(t.status) }}</div>
            <div v-if="t.lastDate" class="bar"><span :style="{ width: barWidth(t.status) }" /></div>
            <div class="care-last">
              every {{ every(t) }}<template v-if="t.lastDate"> · last {{ shortDate(t.lastDate) }}<template
                v-if="t.lastOdometer !== null">, {{ km(t.lastOdometer) }} km</template></template>
            </div>
          </div>
          <button type="button" class="done-btn" @click="emit('done', t)">Done</button>
        </li>
      </ul>
      <button v-if="suggestions.length && !showSuggest" type="button" class="add-item" @click="showSuggest = true">
        + Add suggested tasks
      </button>
      <p class="note">Your own checks, separate from the service centre's schedule. Tap Done each time you do one: a
        not-started task begins counting from its first Done. Due tasks also show on the Fills tab.</p>
    </template>
  </div>
</template>
