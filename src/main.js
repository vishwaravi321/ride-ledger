import { createApp } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import './style.css'

createApp(App).mount('#app')
// Installed apps on Android are usually resumed, not reloaded, so the browser never checks for a new
// version on its own. Check when the app comes back to the screen and every 30 minutes while open;
// with autoUpdate, a found update installs and the page reloads into it.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    const check = () => navigator.onLine && registration.update().catch(() => {})
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    setInterval(check, 30 * 60 * 1000)
  },
})
