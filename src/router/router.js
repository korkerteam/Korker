import { createRouter, createWebHistory } from 'vue-router'
import { supabase } from '@/lib/supabase.js'
import MenuPage from '@/views/footer/MenuPage.vue'

const AUTH_PANELS = new Set(['profile', 'teachers', 'calendar'])

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: MenuPage,
      meta: { title: 'Korker — korepetycje bez ściemy' },
    },
    {
      path: '/profil',
      redirect: (to) => ({ name: 'home', query: { ...to.query, panel: 'profile' } }),
    },
    {
      path: '/nauczyciele',
      redirect: (to) => ({ name: 'home', query: { ...to.query, panel: 'teachers' } }),
    },
    {
      path: '/korker-szukaj',
      redirect: (to) => ({ name: 'home', query: { ...to.query, panel: 'search' } }),
    },
    {
      path: '/szukaj',
      redirect: (to) => ({ name: 'home', query: { ...to.query, panel: 'search' } }),
    },
    {
      path: '/jak-to-dziala',
      name: 'jak-to-dziala',
      component: () => import('@/views/footer/HowItWorks.vue'),
      meta: { title: 'Jak to działa — Korker' },
    },
    {
      path: '/o-projekcie',
      name: 'o-projekcie',
      component: () => import('@/views/footer/AboutProject.vue'),
      meta: { title: 'O projekcie — Korker' },
    },
    {
      path: '/user/:nickname',
      name: 'user-profile',
      component: MenuPage,
      props: true,
      meta: { title: 'Profil użytkownika — Korker' },
      beforeEnter: (to) => {
        const nickname = String(to.params.nickname || '').trim()
        if (!nickname || nickname.length > 60 || /[<>/\\]/.test(nickname)) {
          return { name: 'home' }
        }
        to.params.nickname = decodeURIComponent(nickname)
        return true
      },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFound.vue'),
      meta: { title: 'Nie znaleziono strony — Korker' },
    },
  ],
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return { el: to.hash, behavior: 'smooth', top: 80 }
    if (to.path === from.path) return false
    return { top: 0 }
  },
})

router.beforeEach(async (to) => {
  const requestedPanel = typeof to.query.panel === 'string' ? to.query.panel : null
  if (requestedPanel === 'rank') {
    return { name: 'home', query: { ...to.query, panel: 'ranks' } }
  }

  if (requestedPanel && AUTH_PANELS.has(requestedPanel)) {
    const { data } = await supabase.auth.getSession()
    if (!data.session) {
      return { name: 'home', query: {}, hash: '' }
    }
  }

  return true
})

router.afterEach((to) => {
  if (typeof document !== 'undefined' && to.meta?.title) {
    document.title = to.meta.title
  }
})

router.onError((error, to) => {
  // A failed lazy chunk should not leave the user on a blank screen.
  console.error(`[router] Navigation to ${to?.fullPath} failed`, error)
})

export default router
