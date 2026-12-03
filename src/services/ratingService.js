import { supabase } from '@/lib/supabase.js'

const LOCAL_RATING_STORAGE_KEY = 'korker-local-ratings'
const RATING_TABLE = 'ratings'
const MIN_RATING = 0
const MAX_RATING = 5

/**
 * Normalize a rating to 0..5.
 * Invalid input is rejected (`null`) instead of being clamped: a NaN silently
 * becoming 0 would poison averages with a fake one-star vote.
 */
export function normalizeToFive(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n)) return null
  if (n < MIN_RATING || n > MAX_RATING) return null
  return n
}

async function getCurrentUserId() {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (session?.user?.id) return session.user.id

    const { data } = await supabase.auth.getUser()
    return data?.user?.id || null
  } catch {
    return null
  }
}

function readLocal() {
  try {
    if (typeof window === 'undefined') return new Map()
    const raw = window.localStorage.getItem(LOCAL_RATING_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? new Map(parsed) : new Map()
  } catch {
    return new Map()
  }
}

function writeLocal(map) {
  try {
    if (typeof window === 'undefined') return
    window.localStorage.setItem(LOCAL_RATING_STORAGE_KEY, JSON.stringify([...map.entries()]))
  } catch {}
}

function coerceEntry(raw) {
  if (!raw) return null
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!parsed || typeof parsed !== 'object') return null
    if (!parsed.tutor_auth_id || !parsed.rater_auth_id) return null
    const rating = normalizeToFive(parsed.rating)
    if (rating === null) return null
    return {
      tutor_auth_id: parsed.tutor_auth_id,
      rater_auth_id: parsed.rater_auth_id,
      rating,
    }
  } catch {
    return null
  }
}

async function loadRemoteEntries(tutorAuthId) {
  if (!tutorAuthId) return []
  try {
    const { data, error } = await supabase
      .from(RATING_TABLE)
      .select('tutor_auth_id, rater_auth_id, rating')
      .eq('tutor_auth_id', tutorAuthId)

    if (error) return []
    return (data || [])
      .map((entry) => {
        const rating = normalizeToFive(entry.rating)
        if (rating === null) return null
        return {
          tutor_auth_id: entry.tutor_auth_id,
          rater_auth_id: entry.rater_auth_id,
          rating,
        }
      })
      .filter(Boolean)
  } catch {
    return []
  }
}

export async function getAverageRating(tutorAuthId) {
  if (!tutorAuthId) return { average: 0, count: 0 }

  const map = readLocal()
  const localEntries = []
  for (const [, raw] of map.entries()) {
    const entry = coerceEntry(raw)
    if (entry && entry.tutor_auth_id === tutorAuthId) localEntries.push(entry)
  }

  const remoteEntries = await loadRemoteEntries(tutorAuthId)
  const mergedEntries = [...localEntries, ...remoteEntries]

  const deduped = []
  const seen = new Set()
  for (const entry of mergedEntries) {
    const key = `${entry.tutor_auth_id}:${entry.rater_auth_id}`
    if (seen.has(key)) continue
    seen.add(key)
    deduped.push(entry)
  }

  if (deduped.length) {
    const sum = deduped.reduce((acc, e) => acc + e.rating, 0)
    return { average: sum / deduped.length, count: deduped.length }
  }

  return { average: 0, count: 0 }
}

export async function getMyRatingForTutor(tutorAuthId) {
  if (!tutorAuthId) return null
  const userId = await getCurrentUserId()
  if (!userId) return null

  const map = readLocal()
  const key = `${tutorAuthId}:${userId}`
  const raw = map.get(key)
  if (raw) {
    const parsed = coerceEntry(raw)
    if (parsed) return parsed.rating
  }

  try {
    const { data, error } = await supabase
      .from(RATING_TABLE)
      .select('rating')
      .eq('tutor_auth_id', tutorAuthId)
      .eq('rater_auth_id', userId)
      .maybeSingle()

    if (!error && data) return normalizeToFive(data.rating)
  } catch {}

  return null
}

/**
 * Returns true/false when the account type is known, null when the profile
 * could not be read (so callers can choose fail-open for legacy data).
 */
async function getIsTutorProfile(authId) {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('account_type')
      .eq('auth_id', authId)
      .maybeSingle()
    if (error || !data) return null
    return `${data.account_type || ''}`.toLowerCase().includes('tutor')
  } catch {
    return null
  }
}

export async function submitRating(tutorAuthId, rating) {
  const userId = await getCurrentUserId()
  if (!userId) throw new Error('Musisz być zalogowany, aby ocenić korepetytora')
  if (!tutorAuthId) throw new Error('Nie wskazano korepetytora')
  if (userId === tutorAuthId) throw new Error('Nie możesz ocenić samego siebie')

  const normalized = normalizeToFive(rating)
  if (normalized === null) throw new Error('Ocena musi być liczbą od 0 do 5')

  const [raterIsTutor, targetIsTutor] = await Promise.all([
    getIsTutorProfile(userId),
    getIsTutorProfile(tutorAuthId),
  ])

  if (raterIsTutor === true) {
    throw new Error('Konta korepetytorów nie mogą oceniać innych korepetytorów')
  }
  if (targetIsTutor === false) {
    throw new Error('Wybrany użytkownik nie jest korepetytorem')
  }

  const now = new Date().toISOString()
  const dbPayload = {
    tutor_auth_id: tutorAuthId,
    rater_auth_id: userId,
    rating: normalized,
    updated_at: now,
  }

  // The insert must succeed before we cache the value locally, otherwise a
  // failed remote write would look like a successful rating until reload.
  let { data, error } = await supabase
    .from(RATING_TABLE)
    .upsert(dbPayload, { onConflict: 'tutor_auth_id,rater_auth_id' })
    .select('tutor_auth_id, rater_auth_id, rating, updated_at')
    .single()

  // Older deployments may not have an `updated_at` column. Retry once without
  // it instead of failing the whole rating write against that schema.
  if (error && /updated_at/i.test(error.message || '')) {
    const { updated_at: _ignored, ...payloadWithoutTimestamp } = dbPayload
    ;({ data, error } = await supabase
      .from(RATING_TABLE)
      .upsert(payloadWithoutTimestamp, { onConflict: 'tutor_auth_id,rater_auth_id' })
      .select('tutor_auth_id, rater_auth_id, rating')
      .single())
  }

  if (error) throw error

  // If the DB awards the rater id server-side, never keep a client-spoofed id.
  if (data?.rater_auth_id && data.rater_auth_id !== userId) {
    throw new Error('Nie udało się zapisać oceny dla tego konta')
  }

  const map = readLocal()
  const key = `${tutorAuthId}:${userId}`
  map.set(
    key,
    JSON.stringify({
      tutor_auth_id: tutorAuthId,
      rater_auth_id: userId,
      rating: normalized,
      updated_at: data?.updated_at || now,
    }),
  )
  writeLocal(map)

  try {
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('korker-rating-changed', { detail: { tutorAuthId } }))
    }
  } catch {}

  return normalized
}
