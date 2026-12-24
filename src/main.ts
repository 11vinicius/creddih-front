import 'flatpickr/dist/flatpickr.css'
import 'jsvectormap/dist/jsvectormap.css'
// App styles last so they override vendor CSS
import './assets/main.css'

import { createApp } from 'vue'
import VueApexCharts from 'vue3-apexcharts'
import App from './App.vue'
import router from './router'
import { initRTL } from './composables/useRTL'

const CHUNK_RELOAD_KEY = 'creddih_chunk_reload_once_v1'

function triggerSafeReload(reason: string): void {
  if (typeof window === 'undefined') return
  const alreadyReloaded = sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1'
  if (alreadyReloaded) {
    console.error('[Recovery] Reload já tentado após falha:', reason)
    return
  }
  sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
  window.location.reload()
}

function isChunkLoadError(err: unknown): boolean {
  const message =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : String(err ?? '')
  return (
    /Loading chunk [\d-]+ failed/i.test(message) ||
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message)
  )
}

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  triggerSafeReload('vite:preloadError')
})

window.addEventListener('error', (event) => {
  if (isChunkLoadError(event.error || event.message)) {
    triggerSafeReload('window.error')
  }
})

window.addEventListener('unhandledrejection', (event) => {
  if (isChunkLoadError(event.reason)) {
    event.preventDefault()
    triggerSafeReload('unhandledrejection')
  }
})

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    sessionStorage.removeItem(CHUNK_RELOAD_KEY)
    const currentPath = router.currentRoute.value.fullPath
    if (currentPath) {
      router.replace(currentPath).catch(() => {
        window.location.reload()
      })
    }
  }
})

initRTL()

const app = createApp(App)

app.config.errorHandler = (err, _instance, info) => {
  console.error('[Vue errorHandler]', info, err)
  if (isChunkLoadError(err)) {
    triggerSafeReload(`vue:${info}`)
  }
}

router.onError((err, to) => {
  console.error('[Router error]', to.fullPath, err)
  if (isChunkLoadError(err)) {
    triggerSafeReload(`router:${to.fullPath}`)
  }
})

app.use(router)
app.use(VueApexCharts)

router.isReady().then(() => {
  sessionStorage.removeItem(CHUNK_RELOAD_KEY)
  app.mount('#app')
})