import { ref } from 'vue'

const DB_NAME = 'korker-cache'
const STORE_NAME = 'cities'
const CACHE_KEY = 'miasta_polskie'
const CACHE_VERSION = 2
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const LOCAL_STORAGE_KEY = `korker-cache:${CACHE_KEY}:v${CACHE_VERSION}`

let inFlightRequest = null

function isIndexedDbAvailable() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null
  } catch {
    return false
  }
}

function openDB() {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error('IndexedDB is not available'))
  }

  return new Promise((resolve, reject) => {
    let request
    try {
      request = indexedDB.open(DB_NAME, 1)
    } catch (error) {
      reject(error)
      return
    }

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    request.onblocked = () => reject(new Error('IndexedDB open blocked'))
    request.onsuccess = () => {
      const db = request.result
      // Another tab upgraded/removed the database; drop our handle.
      db.onversionchange = () => db.close()
      resolve(db)
    }
    request.onerror = () => reject(request.error || new Error('IndexedDB open failed'))
  })
}

function isFreshEnvelope(envelope) {
  return (
    envelope &&
    typeof envelope === 'object' &&
    envelope.v === CACHE_VERSION &&
    Array.isArray(envelope.data) &&
    Number.isFinite(envelope.savedAt) &&
    Date.now() - envelope.savedAt < CACHE_TTL_MS
  )
}

function readLocalStorageCache() {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY)
    if (!raw) return null
    const envelope = JSON.parse(raw)
    if (!isFreshEnvelope(envelope)) {
      localStorage.removeItem(LOCAL_STORAGE_KEY)
      return null
    }
    return envelope.data
  } catch {
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY)
    } catch {}
    return null
  }
}

function writeLocalStorageCache(data) {
  try {
    if (typeof localStorage === 'undefined') return false
    localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify({ v: CACHE_VERSION, savedAt: Date.now(), data }),
    )
    return true
  } catch {
    // QuotaExceededError / private mode: cache is optional.
    return false
  }
}

async function getCached() {
  if (!isIndexedDbAvailable()) return readLocalStorageCache()

  let db
  try {
    db = await openDB()
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.get(CACHE_KEY)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error || new Error('IndexedDB read failed'))
    })

    if (isFreshEnvelope(value)) return value.data
    return readLocalStorageCache()
  } catch {
    return readLocalStorageCache()
  } finally {
    try {
      db?.close()
    } catch {}
  }
}

async function setCache(data) {
  const envelope = { v: CACHE_VERSION, savedAt: Date.now(), data }
  let stored = false

  if (isIndexedDbAvailable()) {
    let db
    try {
      db = await openDB()
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        tx.objectStore(STORE_NAME).put(envelope, CACHE_KEY)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'))
        tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'))
      })
      stored = true
    } catch {
      stored = false
    } finally {
      try {
        db?.close()
      } catch {}
    }
  }

  // Also mirror to localStorage as a fallback for private mode / IDB failures.
  // Failures (quota) are non-fatal.
  if (!stored) writeLocalStorageCache(data)
  return stored
}

async function fetchCities() {
  const res = await fetch('/miasta_polskie.json', { headers: { Accept: 'application/json' } })
  if (!res.ok) {
    throw new Error(`Cities request failed with ${res.status}`)
  }
  const data = await res.json()
  if (!Array.isArray(data)) {
    throw new Error('Cities payload has an unexpected shape')
  }
  await setCache(data)
  return data
}

export function useCityCache() {
  const cities = ref([])
  const loading = ref(true)

  /**
   * Load the cities list, using the versioned, TTL-bounded cache when valid.
   * Concurrent callers share one in-flight request.
   */
  async function loadCities() {
    loading.value = true
    try {
      let data = await getCached()
      if (!Array.isArray(data) || data.length === 0) {
        if (!inFlightRequest) {
          inFlightRequest = fetchCities().finally(() => {
            inFlightRequest = null
          })
        }
        data = await inFlightRequest
      }
      if (Array.isArray(data)) cities.value = data
    } catch (error) {
      // No PII, and no stack trace spam in production.
      console.warn('[cities] Could not load city list:', error?.name || 'error')
    } finally {
      loading.value = false
    }
  }

  return { cities, loading, loadCities }
}
