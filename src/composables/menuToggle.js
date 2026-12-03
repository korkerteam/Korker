/**
 * Keep panel navigation in one place so every entry point preserves unrelated
 * query parameters and does not flood browser history.
 */
export function togglePanel(route, router, panel, { replace = true, closeOnSame = true } = {}) {
  if (!route || !router || !panel) return Promise.resolve()

  const isSame = route.query.panel === panel
  const nextQuery = { ...route.query }
  delete nextQuery.search

  if (isSame && closeOnSame) {
    delete nextQuery.panel
  } else {
    nextQuery.panel = panel
  }

  const target = { path: '/', query: nextQuery }
  const navigate = replace ? router.replace : router.push
  return navigate.call(router, target).catch(() => {
    // Navigation can be aborted (e.g. by a guard); it is not an app error.
  })
}

export function toggleProfile(route, router) {
  return togglePanel(route, router, 'profile')
}

export function toggleTeachers(route, router) {
  return togglePanel(route, router, 'teachers')
}

export function toggleRank(route, router) {
  return togglePanel(route, router, 'ranks')
}
