import { ref, computed } from 'vue'
import { supabase } from '@/lib/supabase.js'
import { fetchProfile } from '@/services/profileService.js'

const PROFILE_CACHE_TTL_MS = 5 * 60 * 1000
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const user = ref(null)
const session = ref(null)
const loading = ref(true)
const showAuthModal = ref(false)
const authModalMode = ref('login')

const profileName = ref('')
const profileInitial = ref('?')
const needsProfile = ref(false)
const profileData = ref(null)
const profileLoading = ref(true)

let loadProfilePromise = null
let loadProfilePromiseUserId = null
let lastProfileFetch = 0
let authSubscription = null

function resetProfileState() {
  profileName.value = ''
  profileInitial.value = '?'
  needsProfile.value = false
  profileData.value = null
  lastProfileFetch = 0
  profileLoading.value = false
}

/**
 * Drop the in-memory profile snapshot so the next read fetches fresh data.
 * Components should call this after saving a profile (avatar/nickname/etc.).
 */
export function invalidateProfileCache() {
  profileData.value = null
  lastProfileFetch = 0
}

/**
 * Stop the module-level Supabase auth listener. Exposed for tests/HMR cleanup;
 * the shared singleton deliberately keeps listening for the app lifetime.
 */
export function stopAuthListener() {
  authSubscription?.unsubscribe?.()
  authSubscription = null
}

/**
 * Load the current user's profile.
 *
 * The user id is snapshotted before awaiting so a slow response for the old
 * user can never overwrite the profile of a user who just signed in. Requests
 * are de-duplicated per user id.
 */
async function loadProfile(userId) {
  const uid = userId || user.value?.id
  if (!uid) {
    profileLoading.value = false
    return
  }

  const now = Date.now()
  if (
    profileData.value?.auth_id === uid &&
    lastProfileFetch > 0 &&
    now - lastProfileFetch < PROFILE_CACHE_TTL_MS
  ) {
    return
  }
  if (loadProfilePromise && loadProfilePromiseUserId === uid) return loadProfilePromise

  profileLoading.value = true
  loadProfilePromiseUserId = uid

  const promise = (async () => {
    try {
      const profile = await fetchProfile(uid)
      // Never apply a stale response after a sign-out/sign-in switched users.
      if (user.value?.id !== uid) return

      profileData.value = profile
      lastProfileFetch = Date.now()
      if (profile?.nickname || profile?.name) {
        const display =
          [profile.name, profile.surname].filter(Boolean).join(' ') || profile.nickname
        profileName.value = display
        profileInitial.value = (profile.name || profile.nickname || '').charAt(0).toUpperCase()
        needsProfile.value = false
      } else {
        needsProfile.value = true
      }
    } catch {
      if (user.value?.id === uid) needsProfile.value = true
    } finally {
      // A newer request for another user may already own the shared slot.
      if (loadProfilePromiseUserId === uid) {
        loadProfilePromise = null
        loadProfilePromiseUserId = null
        profileLoading.value = false
      }
    }
  })()

  loadProfilePromise = promise
  return promise
}

function setProfileName(name) {
  profileName.value = name
  profileInitial.value = name?.charAt(0)?.toUpperCase() || '?'
}

function clearNeedsProfile() {
  needsProfile.value = false
}

function applySession(nextSession) {
  session.value = nextSession ?? null
  user.value = nextSession?.user ?? null
  loading.value = false
}

// Module-level subscription: the singleton refs below are shared by every
// component that calls useAuth().
const authListener = supabase.auth.onAuthStateChange((event, newSession) => {
  if (event === 'TOKEN_REFRESHED') {
    applySession(newSession)
    return
  }

  if (event === 'SIGNED_OUT') {
    applySession(null)
    resetProfileState()
    return
  }

  if (event === 'USER_UPDATED') {
    applySession(newSession)
    invalidateProfileCache()
    if (newSession?.user) loadProfile(newSession.user.id)
    else resetProfileState()
    return
  }

  // INITIAL_SESSION, SIGNED_IN, and any future events.
  applySession(newSession)
  if (newSession?.user) {
    loadProfile(newSession.user.id)
  } else {
    resetProfileState()
  }
})
authSubscription = authListener?.data?.subscription ?? null

// profileService is intentionally unaware of this composable (no circular
// import); it announces successful writes via this event instead.
function handleProfileUpdated(event) {
  const changedUserId = event?.detail?.userId ?? null
  if (changedUserId && user.value?.id && changedUserId !== user.value.id) return
  invalidateProfileCache()
  if (user.value?.id) loadProfile(user.value.id)
}

if (typeof window !== 'undefined') {
  window.addEventListener('korker-profile-updated', handleProfileUpdated)
}

supabase.auth
  .getSession()
  .then(({ data, error }) => {
    if (error) throw error
    const currentSession = data?.session ?? null
    applySession(currentSession)
    if (currentSession?.user) {
      loadProfile(currentSession.user.id)
    } else {
      resetProfileState()
    }
  })
  .catch((error) => {
    // No PII: log only the error class/name.
    console.warn('[auth] Could not restore session:', error?.name || 'unknown')
    applySession(null)
    resetProfileState()
  })

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

function normalizePassword(password) {
  return typeof password === 'string' ? password.trim() : ''
}

function validationError(message, code) {
  const error = new Error(message)
  error.code = code
  return error
}

function validateCredentials(email, password) {
  const normalizedEmail = normalizeEmail(email)
  const normalizedPassword = normalizePassword(password)

  if (!normalizedEmail) {
    throw validationError('Podaj adres email', 'validation_failed')
  }
  if (!EMAIL_RE.test(normalizedEmail)) {
    throw validationError('Podaj prawidłowy adres email', 'email_address_invalid')
  }
  if (!normalizedPassword) {
    throw validationError('Podaj hasło', 'validation_failed')
  }
  if (normalizedPassword.length < 6) {
    throw validationError('Hasło musi mieć co najmniej 6 znaków', 'weak_password')
  }

  return { email: normalizedEmail, password: normalizedPassword }
}

export function useAuth() {
  async function signIn(email, password) {
    const credentials = validateCredentials(email, password)
    const { data, error } = await supabase.auth.signInWithPassword(credentials)
    if (error) throw error
    return data
  }

  async function signUp(email, password, options = {}) {
    const credentials = validateCredentials(email, password)
    const { data, error } = await supabase.auth.signUp({ ...credentials, options })
    if (error) throw error
    return data
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }

  function openAuthModal(mode = 'login') {
    authModalMode.value = mode
    showAuthModal.value = true
  }

  function closeAuthModal() {
    showAuthModal.value = false
    authModalMode.value = 'login'
  }

  const isAuthenticated = computed(() => !!user.value)

  return {
    user,
    session,
    loading,
    isAuthenticated,
    showAuthModal,
    authModalMode,
    profileName,
    profileInitial,
    profileData,
    profileLoading,
    setProfileName,
    needsProfile,
    clearNeedsProfile,
    signIn,
    signUp,
    signOut,
    openAuthModal,
    closeAuthModal,
    invalidateProfileCache,
  }
}
