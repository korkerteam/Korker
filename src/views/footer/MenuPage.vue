<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/composables/useAuth.js'
import MenuContent from '@/components/MenuContent.vue'
import HomePage from '@/views/footer/HomePage.vue'
import ProfilePage from '@/views/menu/ProfilePage.vue'
import Ranks from '@/views/menu/Ranks.vue'
import MyTeachers from '@/views/menu/MyTeachers.vue'
import FindKorks from '@/views/menu/FindKorks.vue'
import CalendarView from '@/views/menu/CalendarView.vue'
import UserProfilePage from '@/views/UserProfilePage.vue'

const props = defineProps({
  selectedFilters: {
    type: Object,
    default: () => ({ subjects: [], levels: [], tags: [] }),
  },
  likedTeachers: {
    type: Array,
    default: () => [],
  },
  showSearch: {
    type: Boolean,
    default: true,
  },
  isTutorAccount: {
    type: Boolean,
    default: false,
  },
  nickname: {
    type: String,
    default: null,
  },
})

const emit = defineEmits(['show-teacher', 'remove-liked-teacher', 'like-teacher', 'openAuth'])

const route = useRoute()
const router = useRouter()
const { isAuthenticated, needsProfile, openAuthModal } = useAuth()

const calendarResetKey = ref(0)
const panelRef = ref(null)

const AUTH_PANELS = new Set(['profile', 'teachers', 'calendar'])

const currentPanel = computed(() => {
  const raw = typeof route.query.panel === 'string' ? route.query.panel : null
  return raw === 'rank' ? 'ranks' : raw
})

const panelAnnouncement = computed(() => {
  if (route.name === 'user-profile') return 'Profil użytkownika'
  const labels = {
    profile: 'Profil',
    ranks: 'Ranking',
    search: 'Wyszukiwarka korepetytorów',
    teachers: 'Moi nauczyciele',
    calendar: 'Kalendarz',
  }
  return labels[currentPanel.value] || 'Strona główna'
})

watch(currentPanel, async () => {
  await nextTick()
  panelRef.value?.focus()
})

watch(isAuthenticated, (value) => {
  if (!value && AUTH_PANELS.has(currentPanel.value)) {
    router.replace({ path: '/' })
  }
})

watch(needsProfile, (value) => {
  if (value && currentPanel.value !== 'profile') {
    router.replace({ path: '/', query: { ...route.query, panel: 'profile' } })
  }
})

watch(
  () => route.query.search,
  (search) => {
    const shouldOpen = search !== undefined && search !== '0' && search !== 'false' && search !== ''
    if (shouldOpen) {
      router.replace({ path: '/', query: { ...route.query, search: undefined, panel: 'search' } })
    }
  },
  { immediate: true },
)

function requireAuth() {
  if (!isAuthenticated.value) {
    openAuthModal()
    return false
  }
  return true
}

function navigateToPanel(panel) {
  if (currentPanel.value === panel) {
    router.replace({ path: '/', query: { ...route.query, panel: undefined, search: undefined } })
  } else {
    router.replace({ path: '/', query: { ...route.query, search: undefined, panel } })
  }
}

function handleToggleRank() {
  navigateToPanel('ranks')
}

function handleToggleTeachers() {
  if (!requireAuth()) return
  navigateToPanel('teachers')
}

function handleToggleSearch() {
  navigateToPanel('search')
}

function handleToggleCalendar() {
  if (!requireAuth()) return
  if (currentPanel.value === 'calendar') {
    calendarResetKey.value++
  } else {
    navigateToPanel('calendar')
  }
}
</script>

<template>
  <main ref="panelRef" class="content-row" tabindex="-1">
    <p class="visually-hidden" aria-live="polite">{{ panelAnnouncement }}</p>

    <nav class="left-side" aria-label="Panele aplikacji">
      <MenuContent
        :is-tutor-account="props.isTutorAccount"
        :active-panel="currentPanel"
        @toggle-rank="handleToggleRank"
        @toggle-teachers="handleToggleTeachers"
        @toggle-search="handleToggleSearch"
        @toggle-calendar="handleToggleCalendar"
        @open-auth="emit('openAuth')"
      />
    </nav>

    <div class="right-side">
      <Transition name="fade" mode="out-in">
        <ProfilePage v-if="currentPanel === 'profile'" key="profile" />
        <Ranks v-else-if="currentPanel === 'ranks'" key="ranks" />
        <FindKorks
          v-else-if="currentPanel === 'search'"
          key="search"
          :filters="props.selectedFilters"
          :liked-teachers="props.likedTeachers"
          :is-tutor-account="props.isTutorAccount"
          @close="handleToggleSearch"
          @like-teacher="(t) => emit('like-teacher', t)"
        />
        <MyTeachers
          v-else-if="currentPanel === 'teachers'"
          key="teachers"
          :teachers="props.likedTeachers"
          :is-tutor-account="props.isTutorAccount"
          @show-teacher="(t) => emit('show-teacher', t)"
          @remove-teacher="(t) => emit('remove-liked-teacher', t)"
        />
        <CalendarView
          v-else-if="currentPanel === 'calendar'"
          key="calendar"
          :is-tutor-account="props.isTutorAccount"
          :reset-key="calendarResetKey"
        />
        <UserProfilePage
          v-else-if="route.name === 'user-profile'"
          :key="route.params.nickname"
          :liked-teachers="props.likedTeachers"
          @like-teacher="(t) => emit('like-teacher', t)"
          @remove-liked-teacher="(t) => emit('remove-liked-teacher', t)"
        />
        <HomePage v-else key="home" />
      </Transition>
    </div>
  </main>
</template>

<style scoped>
.content-row {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 26px;
  align-items: stretch;
  min-height: 0;
}

.content-row:focus {
  outline: none;
}

.left-side {
  background: transparent;
  border: none;
  box-shadow: none;
  padding: 0;
  height: 100%;
  overflow: auto;
}

.right-side {
  display: flex;
  flex-direction: column;
  gap: 22px;
  min-width: 0;
  align-items: stretch;
  justify-content: flex-start;
  padding: 23px 0;
  width: 100%;
  overflow-y: visible;
  overflow-x: hidden;
}

@media (max-width: 900px) {
  .content-row {
    grid-template-columns: 1fr;
    gap: 14px;
  }

  .left-side {
    order: 2;
  }

  .right-side {
    order: 1;
    padding: 12px 0 18px;
    gap: 12px;
  }
}
</style>
