import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)

function showConfigBanner() {
  if (typeof document === 'undefined' || document.getElementById('korker-config-banner')) return
  const banner = document.createElement('div')
  banner.id = 'korker-config-banner'
  banner.setAttribute('role', 'alert')
  banner.textContent =
    'Brak konfiguracji Supabase. Uzupełnij VITE_SUPABASE_URL i VITE_SUPABASE_PUBLISHABLE_KEY w pliku .env.'
  banner.style.cssText = [
    'position:fixed',
    'left:16px',
    'right:16px',
    'bottom:16px',
    'z-index:99999',
    'padding:14px 18px',
    'border-radius:14px',
    'background:#b42318',
    'color:#fff',
    'font:600 14px/1.4 system-ui,sans-serif',
    'box-shadow:0 12px 40px rgba(0,0,0,.28)',
  ].join(';')
  document.body.appendChild(banner)
}

if (!isSupabaseConfigured) {
  showConfigBanner()
  console.warn(
    'Missing Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY).',
  )
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseKey || 'public-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'korker-auth',
    },
    realtime: {
      params: { eventsPerSecond: 10 },
      timeout: 20000,
    },
    global: {
      headers: { 'x-application-name': 'korker' },
    },
  },
)
