import { supabase } from '@/lib/supabase.js'

const USERS_TABLE = 'users'
const MAX_SAVED_TUTORS = 200
const PROFILE_CHUNK_SIZE = 100
const TUTOR_COLUMNS =
  'id, auth_id, nickname, name, surname, account_type, city, profile_picture, tutor_post'

async function getAuthUser() {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    return user ?? null
  } catch {
    return null
  }
}

async function requireAuthUser() {
  const user = await getAuthUser()
  if (!user) throw new Error('Musisz być zalogowany, aby zapisywać korepetytorów')
  return user
}

function normalizeSavedIds(value) {
  return Array.isArray(value) ? value.filter(Boolean) : []
}

function chunk(list, size) {
  const chunks = []
  for (let i = 0; i < list.length; i += size) {
    chunks.push(list.slice(i, i + size))
  }
  return chunks
}

export async function fetchSavedTutorIds() {
  const user = await getAuthUser()
  // Reads tolerate a missing session and behave like an empty saved list.
  if (!user) return []

  const { data, error } = await supabase
    .from(USERS_TABLE)
    .select('saved_tutors')
    .eq('auth_id', user.id)
    .maybeSingle()

  if (error) throw error
  return normalizeSavedIds(data?.saved_tutors)
}

export async function addSavedTutor(authId) {
  const user = await requireAuthUser()
  if (!authId) throw new Error('Nie wskazano korepetytora')

  const { data, error } = await supabase
    .from(USERS_TABLE)
    .select('saved_tutors')
    .eq('auth_id', user.id)
    .maybeSingle()

  if (error) throw error

  const current = normalizeSavedIds(data?.saved_tutors)
  if (current.includes(authId)) return
  if (current.length >= MAX_SAVED_TUTORS) {
    throw new Error(`Możesz zapisać maksymalnie ${MAX_SAVED_TUTORS} korepetytorów`)
  }

  const { error: updateError } = await supabase
    .from(USERS_TABLE)
    .update({ saved_tutors: [...current, authId] })
    .eq('auth_id', user.id)

  if (updateError) throw updateError
}

export async function removeSavedTutor(authId) {
  const user = await requireAuthUser()
  if (!authId) throw new Error('Nie wskazano korepetytora')

  const { data, error } = await supabase
    .from(USERS_TABLE)
    .select('saved_tutors')
    .eq('auth_id', user.id)
    .maybeSingle()

  if (error) throw error

  const current = normalizeSavedIds(data?.saved_tutors)
  const updated = current.filter((id) => id !== authId)

  const { error: updateError } = await supabase
    .from(USERS_TABLE)
    .update({ saved_tutors: updated })
    .eq('auth_id', user.id)

  if (updateError) throw updateError
}

export async function fetchTutorProfiles(authIds) {
  const ids = Array.isArray(authIds)
    ? [...new Set(authIds.filter((id) => typeof id === 'string' || typeof id === 'number'))]
    : []
  if (!ids.length) return []

  const profiles = []
  // PostgREST `in()` lists are passed as a URL; chunking keeps requests well
  // below URL limits even for large saved lists.
  for (const group of chunk(ids, PROFILE_CHUNK_SIZE)) {
    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select(TUTOR_COLUMNS)
      .in('auth_id', group)

    if (error) throw error
    if (Array.isArray(data)) profiles.push(...data)
  }

  return profiles
}
