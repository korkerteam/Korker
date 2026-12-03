function getAccountType(profile) {
  return [profile?.account_type, profile?.accountType].find(Boolean) || ''
}

function isTutorAccountType(accountType = '') {
  return `${accountType}`.toLowerCase().includes('tutor')
}

function normalizeAuthIds(authIds) {
  const list = Array.isArray(authIds) ? authIds : []
  const seen = new Set()
  const result = []
  for (const raw of list) {
    if (raw == null) continue
    const id = typeof raw === 'string' ? raw.trim() : raw
    if (id === '') continue
    if (typeof id !== 'string' && typeof id !== 'number') continue
    const key = String(id)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(id)
  }
  return result
}

/**
 * Build the liked-teachers list.
 *
 * Returns profiles in the same order as `authIds` (the order the user liked
 * them), drops ids that have no profile, and keeps `profile.id` in its original
 * database type (numeric ids stay numbers). `missingAuthIds` is attached as a
 * non-enumerable property so existing array consumers are unaffected.
 *
 * Note: `isTutorAccount` intentionally inverts the filter — a tutor viewing
 * their saved list sees students, while a student sees tutors.
 */
export function buildLikedTeachersStateDetailed(
  authIds = [],
  profiles = [],
  isTutorAccount = false,
) {
  const ids = normalizeAuthIds(authIds)
  const rows = Array.isArray(profiles) ? profiles : []

  const byAuthId = new Map()
  for (const profile of rows) {
    if (!profile?.auth_id) continue
    byAuthId.set(String(profile.auth_id), profile)
  }

  const result = []
  const missingAuthIds = []

  for (const id of ids) {
    const profile = byAuthId.get(String(id))
    if (!profile) {
      missingAuthIds.push(id)
      continue
    }

    const accountType = getAccountType(profile)
    const isTutor = isTutorAccountType(accountType)
    if (isTutorAccount ? isTutor : !isTutor) continue
    result.push(profile)
  }

  return { profiles: result, missingAuthIds }
}

export function buildLikedTeachersState(authIds = [], profiles = [], isTutorAccount = false) {
  const { profiles: result, missingAuthIds } = buildLikedTeachersStateDetailed(
    authIds,
    profiles,
    isTutorAccount,
  )
  if (missingAuthIds.length) {
    Object.defineProperty(result, 'missingAuthIds', {
      value: missingAuthIds,
      enumerable: false,
      configurable: true,
    })
  }
  return result
}

export { getAccountType, isTutorAccountType }
