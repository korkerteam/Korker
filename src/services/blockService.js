import { supabase } from '@/lib/supabase.js'

// Supabase auth users use UUIDs. The table may also accept legacy numeric ids,
// but mutations must never send an arbitrary string into a UUID column.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isValidUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value)
}

function assertUuid(value, label = 'użytkownika') {
  if (!isValidUuid(value)) {
    throw new Error(`Nieprawidłowy identyfikator ${label}`)
  }
}

async function getAuthUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error) {
    // A missing/expired session is not a query failure.
    if (error.status === 401 || error.name === 'AuthSessionMissingError') return null
    throw error
  }
  return user ?? null
}

export async function blockUser(blockedId) {
  assertUuid(blockedId)
  const user = await getAuthUser()
  if (!user) throw new Error('Musisz być zalogowany, aby zablokować użytkownika')
  if (user.id === blockedId) throw new Error('Nie możesz zablokować samego siebie')

  // Only an *active* block makes a new block a no-op. A previously unblocked
  // period stays untouched so message filtering keeps its history.
  const { data: active, error: activeError } = await supabase
    .from('blocked_users')
    .select('id')
    .eq('blocker_id', user.id)
    .eq('blocked_id', blockedId)
    .is('unblocked_at', null)
    .maybeSingle()

  if (activeError) throw activeError
  if (active) return { blocked: true, alreadyBlocked: true }

  const { error: insertError } = await supabase
    .from('blocked_users')
    .insert({ blocker_id: user.id, blocked_id: blockedId })

  if (!insertError) return { blocked: true, alreadyBlocked: false }

  // Some deployments enforce one row per pair. In that case create a new
  // period by resetting the old row instead of overwriting blocked_at blindly.
  const isUniqueViolation =
    insertError.code === '23505' || /duplicate|unique/i.test(insertError.message || '')
  if (!isUniqueViolation) throw insertError

  const { data: latest, error: latestError } = await supabase
    .from('blocked_users')
    .select('id')
    .eq('blocker_id', user.id)
    .eq('blocked_id', blockedId)
    .order('blocked_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (latestError) throw latestError
  if (!latest) throw insertError

  const { error: updateError } = await supabase
    .from('blocked_users')
    .update({ blocked_at: new Date().toISOString(), unblocked_at: null })
    .eq('id', latest.id)
  if (updateError) throw updateError

  return { blocked: true, alreadyBlocked: false }
}

export async function unblockUser(blockedId) {
  assertUuid(blockedId)
  const user = await getAuthUser()
  if (!user) throw new Error('Musisz być zalogowany, aby odblokować użytkownika')

  const { data, error } = await supabase
    .from('blocked_users')
    .update({ unblocked_at: new Date().toISOString() })
    .eq('blocker_id', user.id)
    .eq('blocked_id', blockedId)
    .is('unblocked_at', null)
    .select('id')

  if (error) throw error

  // `false` explicitly signals there was no active block to remove.
  return Array.isArray(data) && data.length > 0
}

export async function isBlockedByMe(targetId) {
  if (!isValidUuid(targetId)) return false
  const user = await getAuthUser()
  if (!user) return false

  const { data, error } = await supabase
    .from('blocked_users')
    .select('id')
    .eq('blocker_id', user.id)
    .eq('blocked_id', targetId)
    .is('unblocked_at', null)
    .maybeSingle()

  if (error) throw error
  return !!data
}

export async function isBlockingMe(targetId) {
  if (!isValidUuid(targetId)) return false
  const user = await getAuthUser()
  if (!user) return false

  const { data, error } = await supabase
    .from('blocked_users')
    .select('id')
    .eq('blocker_id', targetId)
    .eq('blocked_id', user.id)
    .is('unblocked_at', null)
    .maybeSingle()

  if (error) throw error
  return !!data
}

export async function getBlockedIds() {
  const user = await getAuthUser()
  if (!user) return []

  const { data, error } = await supabase
    .from('blocked_users')
    .select('blocked_id')
    .eq('blocker_id', user.id)
    .is('unblocked_at', null)

  if (error) throw error
  return (data || []).map((r) => r.blocked_id)
}

export async function getBlockingMeIds() {
  const user = await getAuthUser()
  if (!user) return []

  const { data, error } = await supabase
    .from('blocked_users')
    .select('blocker_id')
    .eq('blocked_id', user.id)
    .is('unblocked_at', null)

  if (error) throw error
  return (data || []).map((r) => r.blocker_id)
}

/**
 * Block periods used to filter historical messages.
 * Paginated so a long block history cannot force an unbounded query.
 */
export async function getBlockedPeriods({ page = 0, pageSize = 1000 } = {}) {
  const user = await getAuthUser()
  if (!user) return []

  const safePage = Number.isInteger(page) && page >= 0 ? page : 0
  const safePageSize = Number.isInteger(pageSize) ? Math.min(Math.max(pageSize, 1), 1000) : 1000
  const from = safePage * safePageSize
  const to = from + safePageSize - 1

  const { data, error } = await supabase
    .from('blocked_users')
    .select('blocked_id, blocked_at, unblocked_at')
    .eq('blocker_id', user.id)
    .order('blocked_at', { ascending: false })
    .range(from, to)

  if (error) throw error
  return data || []
}
