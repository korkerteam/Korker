import './assets/main.css'

import { createApp } from 'vue'
import App from './App.vue'
import router from './router/router'

const app = createApp(App)

app.config.errorHandler = (error, instance, info) => {
  console.error('[korker] Unhandled component error:', info, error)
}

if (import.meta.env.DEV) {
  app.config.warnHandler = (message, instance, trace) => {
    console.warn('[korker] Vue warning:', message, trace)
  }
}

window.addEventListener('error', (event) => {
  console.error('[korker] Uncaught error:', event.error || event.message)
})

window.addEventListener('unhandledrejection', (event) => {
  console.error('[korker] Unhandled promise rejection:', event.reason)
})

app.use(router)
app.mount('#app')
