<script setup>
import { ref } from 'vue'
import LogView from './views/LogView.vue'
import StatsView from './views/StatsView.vue'
import SettingsView from './views/SettingsView.vue'
import FillForm from './components/FillForm.vue'
import ServiceView from './views/ServiceView.vue'
import ServiceForm from './components/ServiceForm.vue'
import { state, vehicle } from './lib/store.js'
import { signIn } from './lib/firebase.js'

const tab = ref('log')
const editing = ref(null) // null = closed, {} = new fill, entry = edit
const editingService = ref(null)
const signInError = ref('')

async function doSignIn() {
  signInError.value = ''
  try {
    await signIn()
  } catch (err) {
    signInError.value = err.code === 'auth/network-request-failed' ? 'No network. Sign in once while online.' : err.message
  }
}
</script>

<template>
  <div v-if="!state.authReady" class="splash">Ride Ledger</div>

  <main v-else-if="!state.user" class="login">
    <img src="/icon-192.png" alt="" width="96" height="96" />
    <h1>Ride Ledger</h1>
    <p>Fuel and running costs for your bike.</p>
    <button class="primary" @click="doSignIn">Sign in with Google</button>
    <p v-if="signInError" class="error">{{ signInError }}</p>
  </main>

  <template v-else>
    <header class="topbar">
      <h1>{{ vehicle?.name ?? 'Ride Ledger' }}</h1>
      <span class="sync" :class="{ off: !state.online, pending: state.pendingWrites }">
        {{ !state.online ? 'offline' : state.pendingWrites ? 'syncing' : 'synced' }}
      </span>
    </header>
    <p v-if="state.error" class="error banner" @click="state.error = ''">{{ state.error }}</p>

    <main class="content">
      <LogView v-if="tab === 'log'" @edit="(e) => (editing = e)" />
      <ServiceView v-else-if="tab === 'service'" @edit="(s) => (editingService = s)" />
      <StatsView v-else-if="tab === 'stats'" />
      <SettingsView v-else />
    </main>

    <button v-if="tab === 'log' && vehicle" class="fab" aria-label="Add fill" @click="editing = {}">+</button>
    <button v-if="tab === 'service' && vehicle" class="fab" aria-label="Log service" @click="editingService = {}">+</button>

    <nav class="tabs">
      <button :class="{ on: tab === 'log' }" @click="tab = 'log'">Fills</button>
      <button :class="{ on: tab === 'service' }" @click="tab = 'service'">Service</button>
      <button :class="{ on: tab === 'stats' }" @click="tab = 'stats'">Stats</button>
      <button :class="{ on: tab === 'settings' }" @click="tab = 'settings'">Settings</button>
    </nav>

    <FillForm v-if="editing" :entry="editing.id ? editing : null" @close="editing = null" />
    <ServiceForm v-if="editingService" :service="editingService.id ? editingService : null" @close="editingService = null" />
  </template>
</template>
