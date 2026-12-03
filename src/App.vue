<script setup>
import { ref, provide, onMounted, onUnmounted, watch, computed, inject, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import HeaderKorker from './components/HeaderKorker.vue'
import SearchBar from './components/header/SearchBar.vue'
import CzatCzatSahur from './components/CzatCzatSahur.vue'
import TeacherOverlay from './components/TeacherOverlay.vue'
import MainContent from './views/footer/MenuPage.vue'
import LoginButton from './components/header/LoginButton.vue'
import AuthModal from './components/auth/AuthModal.vue'
import FooterKorker from './components/FooterKorker.vue'
import AppIcon from './components/AppIcon.vue'
import { useAuth } from '@/composables/useAuth.js'
import { useMessaging } from '@/composables/useMessaging.js'
import {
  fetchSavedTutorIds,
  addSavedTutor,
  removeSavedTutor,
  fetchTutorProfiles,
} from '@/services/likeService.js'
import { buildLikedTeachersState } from '@/utils/savedTutorState.js'

const route = useRoute()
const router = useRouter()
const { showAuthModal, openAuthModal, closeAuthModal, profileData, isAuthenticated } = useAuth()
const { activeUserId } = useMessaging()
const { showChatGlobal } = inject('globalChat', {
  showChatGlobal: ref(false),
  chatTargetUserId: ref(null),
  openChatWithUser: () => {},
})

const selectedFilters = ref({ subjects: [], levels: [], tags: [] })
const likedTeachers = ref([])
const currentTeacher = ref(null)
const isDarkMode = ref(false)
const isHighContrast = ref(false)
const showSettingsMenu = ref(false)
const mobileMenuOpen = ref(false)
const isMobileViewport = ref(false)
const mobileMenuPanel = ref(null)
const settingsPanel = ref(null)
const toast = ref(null)
let toastTimer = null

const isTutorAccount = computed(() =>
  `${[profileData.value?.account_type, profileData.value?.accountType].find(Boolean) || ''}`
    .toLowerCase()
    .includes('tutor'),
)

function notify(message, type = 'error') {
  toast.value = { message, type }
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.value = null
  }, 5000)
}

provide('notify', notify)

function updateMobileViewport() {
  isMobileViewport.value = window.innerWidth <= 768
}

const isChatDocked = computed(
  () => isMobileViewport.value && showChatGlobal.value && !!activeUserId.value,
)

async function loadSavedTutors() {
  try {
    const authIds = await fetchSavedTutorIds()
    const profiles = authIds.length ? await fetchTutorProfiles(authIds) : []
    likedTeachers.value = buildLikedTeachersState(authIds, profiles, isTutorAccount.value)
  } catch (error) {
    console.error('Failed to load saved tutors:', error)
    notify('Nie udało się wczytać zapisanych nauczycieli. Spróbuj ponownie.')
  }
}

// One watcher, one fetch: profile identity and tutor state both matter.
watch(
  [() => profileData.value?.auth_id || profileData.value?.id, isTutorAccount],
  ([profileId]) => {
    if (profileId) loadSavedTutors()
    else likedTeachers.value = []
  },
  { immediate: true },
)

const chatTargetUserId = ref(null)

provide('globalChat', {
  showChatGlobal,
  chatTargetUserId,
  openChatWithUser(userId) {
    chatTargetUserId.value = userId
    showChatGlobal.value = true
  },
})

function normalizeTeacher(teacher, teacherId) {
  const base = teacherId ? { ...teacher, id: teacherId } : { ...teacher }
  if (base.tutor_post && (Array.isArray(base.tutor_post) || typeof base.tutor_post === 'object')) {
    return base
  }
  return {
    ...base,
    profile_picture: base.profile_picture || base.image || null,
    tutor_post: [
      {
        subject: base.subject || '',
        level: base.level || '',
        tags: base.tags || [],
        description: base.bio || '',
        price: typeof base.price === 'number' ? base.price : null,
        city: base.city || '',
        lessonPlace: base.lessonPlace || '',
        weeklyAvailability: base.weeklyAvailability || {},
      },
    ],
  }
}

async function handleTeacherLike(teacher) {
  if (!teacher) return

  const teacherId = teacher?.id != null ? String(teacher.id) : null
  const exists = likedTeachers.value.some((item) => {
    const itemId = item?.id != null ? String(item.id) : null
    return itemId && teacherId ? itemId === teacherId : item?.name === teacher?.name
  })

  if (exists) return

  const normalizedTeacher = normalizeTeacher(teacher, teacherId)
  likedTeachers.value = [...likedTeachers.value, normalizedTeacher]

  const authId = teacher.auth_id
  if (authId) {
    try {
      await addSavedTutor(authId)
      await loadSavedTutors()
    } catch (error) {
      console.error('Failed to persist saved tutor:', error)
      notify('Nie udało się zapisać nauczyciela. Spróbuj ponownie.')
    }
  }
}

function showTeacherProfile(teacher) {
  currentTeacher.value = teacher || null
}

provide('showTeacherProfile', showTeacherProfile)

async function removeLikedTeacher(teacher) {
  if (!teacher) return

  const teacherId = teacher.id !== undefined ? String(teacher.id) : undefined
  likedTeachers.value = likedTeachers.value.filter((t) => {
    const itemId = t.id !== undefined ? String(t.id) : undefined
    return itemId !== undefined && teacherId !== undefined
      ? itemId !== teacherId
      : t.name !== teacher.name
  })

  if (
    currentTeacher.value &&
    (currentTeacher.value.id !== undefined && teacherId !== undefined
      ? String(currentTeacher.value.id) === teacherId
      : currentTeacher.value.name === teacher.name)
  ) {
    currentTeacher.value = null
  }

  const authId = teacher.auth_id
  if (authId) {
    try {
      await removeSavedTutor(authId)
    } catch (error) {
      console.error('Failed to remove saved tutor:', error)
      notify('Nie udało się usunąć nauczyciela. Spróbuj ponownie.')
    }
  }
}

function applyTheme(nextValue) {
  const theme = nextValue ? 'dark' : 'light'
  document.documentElement.setAttribute('data-theme', theme)
  document.documentElement.style.colorScheme = theme
  isDarkMode.value = nextValue
  localStorage.setItem('korker-theme', theme)
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((meta) => meta.setAttribute('content', nextValue ? '#0f172a' : '#eff5ff'))
}

function applyAccessibility(nextValue) {
  const contrast = nextValue ? 'high' : 'default'
  document.documentElement.setAttribute('data-contrast', contrast)
  document.documentElement.style.setProperty('--contrast-mode', contrast)
  isHighContrast.value = nextValue
  localStorage.setItem('korker-high-contrast', String(nextValue))
}

function toggleTheme() {
  applyTheme(!isDarkMode.value)
}

function toggleHighContrast() {
  applyAccessibility(!isHighContrast.value)
}

function toggleSettingsMenu() {
  if (!showSettingsMenu.value) {
    // Only one overlay at a time: opening settings dismisses the mobile
    // menu and the auth dialog so backdrops never stack.
    closeMobileMenu()
    closeAuthModal()
  }
  showSettingsMenu.value = !showSettingsMenu.value
  if (showSettingsMenu.value) {
    nextTick(() => settingsPanel.value?.querySelector('input')?.focus())
  }
}

function closeSettingsMenu(restoreFocus = false) {
  showSettingsMenu.value = false
  if (restoreFocus) nextTick(() => document.querySelector('.settings-fab')?.focus())
}

function toggleMobileMenu() {
  if (!mobileMenuOpen.value) closeSettingsMenu()
  mobileMenuOpen.value = !mobileMenuOpen.value
  if (mobileMenuOpen.value) {
    nextTick(() => mobileMenuPanel.value?.querySelector('button')?.focus())
  }
}

function closeMobileMenu(restoreFocus = false) {
  mobileMenuOpen.value = false
  if (restoreFocus) nextTick(() => document.querySelector('.mobile-menu-trigger')?.focus())
}

function onGlobalKeydown(event) {
  if (event.key !== 'Escape') return
  if (mobileMenuOpen.value) {
    event.stopPropagation()
    closeMobileMenu(true)
  } else if (showSettingsMenu.value) {
    event.stopPropagation()
    closeSettingsMenu(true)
  }
}

function trapFocus(event, container) {
  if (event.key !== 'Tab' || !container) return
  const focusable = container.querySelectorAll(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )
  if (!focusable.length) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function requireAuth() {
  if (!isAuthenticated.value) {
    openAuthModal()
    return false
  }
  return true
}

function navigateToPanel(panel) {
  if (route.query.panel === panel) {
    router.push({ path: '/', query: { ...route.query, panel: undefined } })
  } else {
    router.push({ path: '/', query: { ...route.query, panel } })
  }
}

function handleToggleProfile() {
  navigateToPanel('profile')
  closeMobileMenu()
}

function handleToggleRank() {
  navigateToPanel('ranks')
  closeMobileMenu()
}

function handleToggleTeachers() {
  if (!requireAuth()) return
  navigateToPanel('teachers')
  closeMobileMenu()
}

function handleToggleSearch() {
  navigateToPanel('search')
  closeMobileMenu()
}

function handleToggleCalendar() {
  if (!requireAuth()) return
  navigateToPanel('calendar')
  closeMobileMenu()
}

function syncThemeFromStorage() {
  const savedTheme = localStorage.getItem('korker-theme')
  const savedContrast = localStorage.getItem('korker-high-contrast')
  if (savedTheme) applyTheme(savedTheme === 'dark')
  if (savedContrast !== null) applyAccessibility(savedContrast === 'true')
}

// The auth dialog takes over the screen: dismiss any menu-level overlay
// so only one backdrop dims the page at a time.
watch(showAuthModal, (open) => {
  if (open) {
    closeSettingsMenu()
    closeMobileMenu()
  }
})

onMounted(() => {
  updateMobileViewport()
  window.addEventListener('resize', updateMobileViewport)
  window.addEventListener('keydown', onGlobalKeydown)
  window.addEventListener('storage', syncThemeFromStorage)

  const savedTheme = localStorage.getItem('korker-theme')
  const savedContrast = localStorage.getItem('korker-high-contrast')
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  applyTheme(savedTheme ? savedTheme === 'dark' : prefersDark)
  applyAccessibility(savedContrast === 'true')
})

onUnmounted(() => {
  window.removeEventListener('resize', updateMobileViewport)
  window.removeEventListener('keydown', onGlobalKeydown)
  window.removeEventListener('storage', syncThemeFromStorage)
  clearTimeout(toastTimer)
})
</script>

<template>
  <a class="skip-link" href="#main-content">Przejdź do treści</a>

  <div class="main-layout">
    <div class="top-row">
      <HeaderKorker />

      <div class="search-block">
        <SearchBar />
        <LoginButton @login="openAuthModal" />
        <button
          class="mobile-menu-trigger"
          type="button"
          aria-label="Otwórz menu"
          :aria-expanded="mobileMenuOpen"
          aria-controls="mobile-menu-panel"
          @click="toggleMobileMenu"
        >
          <AppIcon name="menu" :size="22" />
        </button>
      </div>
    </div>

    <AuthModal v-if="showAuthModal" @close="closeAuthModal" />

    <TeacherOverlay :teacher="currentTeacher" @close="currentTeacher = null" />

    <div v-if="mobileMenuOpen" class="mobile-menu-backdrop" @click="closeMobileMenu()">
      <nav
        id="mobile-menu-panel"
        ref="mobileMenuPanel"
        class="mobile-menu-panel"
        aria-label="Menu główne"
        @click.stop
        @keydown.tab="trapFocus($event, mobileMenuPanel)"
      >
        <button
          class="mobile-menu-item"
          type="button"
          :aria-current="route.query.panel === 'search' ? 'page' : undefined"
          @click="handleToggleSearch"
        >
          <span class="mobile-menu-icon"><AppIcon name="search" :size="20" /></span>
          <span>{{ isTutorAccount ? 'Zobacz innych nauczycieli' : 'Szukaj korepetycji' }}</span>
        </button>
        <button
          class="mobile-menu-item"
          type="button"
          :aria-current="route.query.panel === 'ranks' ? 'page' : undefined"
          @click="handleToggleRank"
        >
          <span class="mobile-menu-icon"><AppIcon name="military_tech" :size="20" /></span>
          <span>Ranking</span>
        </button>
        <button
          class="mobile-menu-item"
          type="button"
          :aria-current="route.query.panel === 'teachers' ? 'page' : undefined"
          @click="handleToggleTeachers"
        >
          <span class="mobile-menu-icon"><AppIcon name="group" :size="20" /></span>
          <span>{{ isTutorAccount ? 'Moi studenci' : 'Moi nauczyciele' }}</span>
        </button>
        <button
          class="mobile-menu-item"
          type="button"
          :aria-current="route.query.panel === 'calendar' ? 'page' : undefined"
          @click="handleToggleCalendar"
        >
          <span class="mobile-menu-icon"><AppIcon name="calendar_month" :size="20" /></span>
          <span>Kalendarz</span>
        </button>
      </nav>
    </div>

    <div id="main-content" class="main-content-area" tabindex="-1">
      <template v-if="['home', 'user-profile'].includes(route.name)">
        <MainContent
          :selected-filters="selectedFilters"
          :liked-teachers="likedTeachers"
          :show-search="!isTutorAccount"
          :is-tutor-account="isTutorAccount"
          @update:selected-filters="selectedFilters = $event"
          @show-teacher="showTeacherProfile"
          @like-teacher="handleTeacherLike"
          @remove-liked-teacher="removeLikedTeacher"
          @open-auth="() => openAuthModal('login')"
        />
      </template>

      <template v-else>
        <router-view />
      </template>
    </div>

    <CzatCzatSahur />

    <button
      v-if="!isChatDocked"
      class="settings-fab"
      :class="{ 'is-open': showSettingsMenu }"
      type="button"
      title="Ustawienia motywu"
      aria-label="Ustawienia motywu"
      :aria-expanded="showSettingsMenu"
      aria-controls="settings-menu"
      @click="toggleSettingsMenu"
    >
      <AppIcon name="settings" :size="24" />
    </button>

    <div v-if="showSettingsMenu" class="settings-menu-backdrop" @click="closeSettingsMenu(true)">
      <div
        id="settings-menu"
        ref="settingsPanel"
        class="settings-menu"
        role="dialog"
        aria-label="Ustawienia motywu"
        @click.stop
        @keydown.tab="trapFocus($event, settingsPanel)"
      >
        <div class="settings-menu-title">Ustawienia</div>

        <label class="setting-row" :class="{ active: isDarkMode }">
          <span class="setting-label">Tryb ciemny</span>
          <input
            type="checkbox"
            role="switch"
            :checked="isDarkMode"
            :aria-checked="isDarkMode"
            @change="toggleTheme"
          />
          <span class="setting-slider" aria-hidden="true"></span>
        </label>

        <label class="setting-row" :class="{ active: isHighContrast }">
          <span class="setting-label">Wysoki kontrast</span>
          <input
            type="checkbox"
            role="switch"
            :checked="isHighContrast"
            :aria-checked="isHighContrast"
            @change="toggleHighContrast"
          />
          <span class="setting-slider" aria-hidden="true"></span>
        </label>
      </div>
    </div>

    <FooterKorker />

    <div v-if="toast" class="toast" role="status" aria-live="polite">
      <AppIcon :name="toast.type === 'error' ? 'error' : 'check_circle'" :size="20" />
      <span>{{ toast.message }}</span>
      <button
        type="button"
        class="toast-close"
        aria-label="Zamknij powiadomienie"
        @click="toast = null"
      >
        <AppIcon name="close" :size="18" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.main-layout {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  position: relative;
}

.main-content-area {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 0 0 20px;
}

.top-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  position: relative;
  z-index: var(--z-menu);
}

.search-block {
  display: flex;
  align-items: center;
  margin-left: auto;
  gap: 8px;
  flex-wrap: nowrap;
  flex: 0 1 auto;
  justify-content: flex-end;
  position: relative;
  z-index: var(--z-search-popup);
  overflow: visible;
  margin-right: 15px;
}

.mobile-menu-trigger {
  display: none;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-strong);
  color: var(--text-strong);
  box-shadow: var(--shadow-soft);
  cursor: pointer;
}

.mobile-menu-trigger:hover {
  border-color: var(--accent-strong);
}

.mobile-menu-backdrop {
  display: none;
}

.settings-fab {
  position: fixed;
  bottom: 24px;
  left: 24px;
  z-index: var(--z-fab);
  width: var(--fab-size);
  height: var(--fab-size);
  border-radius: 50%;
  border: none;
  background: var(--accent);
  color: var(--accent-contrast);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.24);
  transition:
    transform var(--motion-base) var(--motion-easing),
    box-shadow var(--motion-base) ease;
}

.settings-fab:hover {
  transform: scale(1.06);
  box-shadow: 0 8px 28px rgba(15, 23, 42, 0.3);
}

.settings-fab.is-open {
  z-index: calc(var(--z-menu) + 1);
}

.settings-menu-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-menu);
  display: flex;
  align-items: flex-end;
  justify-content: flex-start;
  padding: 0 0 96px 24px;
  background: rgba(2, 6, 23, 0.45);
  backdrop-filter: blur(var(--overlay-blur));
}

.settings-menu {
  background: var(--surface-strong);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 14px 16px;
  min-width: 230px;
  box-shadow: var(--shadow);
}

.settings-menu-title {
  font-size: 0.95rem;
  font-weight: 700;
  margin-bottom: 10px;
  color: var(--text);
}

.setting-row {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  font-size: 0.92rem;
  margin-top: 8px;
  color: var(--text);
}

.setting-row input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.setting-row input:focus-visible + .setting-slider {
  outline: 2px solid var(--accent-strong);
  outline-offset: 3px;
  box-shadow: var(--focus-ring);
}

.setting-slider {
  position: relative;
  width: 46px;
  height: 26px;
  border-radius: var(--radius-pill);
  background: var(--border);
  transition: background var(--motion-fast) ease;
}

.setting-slider::before {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--surface-strong);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.18);
  transition: transform var(--motion-fast) ease;
}

.setting-row.active .setting-slider {
  background: var(--accent);
}

.setting-row.active .setting-slider::before {
  transform: translateX(20px);
}

.setting-label {
  color: var(--text-muted);
  flex: 1;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: var(--z-toast);
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: min(92vw, 520px);
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: var(--surface-strong);
  color: var(--text);
  border: 1px solid var(--border);
  box-shadow: var(--shadow);
  font-weight: 600;
}

.toast > .material-symbols-rounded {
  color: var(--danger);
}

.toast-close {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  margin-left: auto;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

@media (max-width: 768px) {
  .top-row {
    flex-direction: row;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    padding: 6px 0;
  }

  .search-block {
    gap: 4px;
    margin-right: 8px;
    max-width: none;
  }

  .mobile-menu-trigger {
    display: inline-flex;
    width: 40px;
    height: 40px;
  }

  .mobile-menu-backdrop {
    display: flex;
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.32);
    z-index: var(--z-drawer);
    padding: 76px 14px 14px;
    justify-content: flex-end;
    align-items: flex-start;
    backdrop-filter: blur(4px);
  }

  .mobile-menu-panel {
    display: grid;
    gap: 10px;
    width: min(86vw, 300px);
    padding: 12px;
    border-radius: var(--radius-md);
    background: var(--surface-strong);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
  }

  .mobile-menu-item {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 48px;
    padding: 10px 12px;
    border: none;
    border-radius: var(--radius-sm);
    background: var(--surface-muted);
    color: var(--text);
    font-size: 0.92rem;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
  }

  .mobile-menu-item[aria-current='page'] {
    background: var(--accent-soft);
    color: var(--accent-strong);
    box-shadow: inset 0 0 0 2px var(--accent);
  }

  .mobile-menu-icon {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: var(--accent-soft);
    color: var(--accent-strong);
    flex-shrink: 0;
  }

  .main-content-area {
    padding: 0 0 16px;
  }

  .settings-fab {
    width: var(--fab-size-mobile);
    height: var(--fab-size-mobile);
    bottom: 16px;
    left: 16px;
  }

  .settings-menu-backdrop {
    align-items: flex-end;
    justify-content: flex-start;
    padding: 16px 16px 76px 16px;
  }

  .settings-menu {
    width: min(100%, 320px);
  }

  .toast {
    bottom: 76px;
  }
}
</style>
