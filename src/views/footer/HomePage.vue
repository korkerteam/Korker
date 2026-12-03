<script setup>
import { computed, ref, inject, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase.js'
import { useAuth } from '@/composables/useAuth.js'
import { useMessaging, getDisplayName } from '@/composables/useMessaging.js'
import AppIcon from '@/components/AppIcon.vue'

const router = useRouter()
const route = useRoute()

const { profileData, user } = useAuth()
const { conversations, notifications, markNotificationRead } = useMessaging()

const { openChatWithUser } = inject('globalChat', {
  openChatWithUser: () => {},
})

const SEEN_STORAGE_KEY = 'korker-seen-lesson-notifs'

function loadSeenIds() {
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_STORAGE_KEY) || '[]')
    return new Set(Array.isArray(raw) ? raw : [])
  } catch {
    return new Set()
  }
}

function persistSeenIds() {
  try {
    localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify([...seenLessonNotifIds.value]))
  } catch {
    /* storage may be unavailable (private mode) — badges simply repeat */
  }
}

const isTutorAccount = computed(() => {
  const accountType = [profileData.value?.account_type, profileData.value?.accountType].find(
    Boolean,
  )
  return `${accountType || ''}`.toLowerCase().includes('tutor')
})

const upcomingLessons = ref([])
const upcomingLoading = ref(false)
const upcomingError = ref('')
const otherUsers = ref({})
const lessonNotifs = ref([])
const seenLessonNotifIds = ref(loadSeenIds())

const notificationsToShow = computed(() => {
  const pendingFromChat = (notifications.value || []).filter((notif) => !notif.isRead)
  const pendingFromConversations = (conversations.value || [])
    .filter((conversation) => conversation.unread > 0)
    .map((conversation) => ({
      id: conversation.userId,
      senderId: conversation.userId,
      sender: conversation.name || 'Użytkownik',
      message: conversation.lastMessage || 'Nowa wiadomość…',
      time: conversation.lastTimeLabel || 'Teraz',
      isRead: false,
    }))

  const merged = new Map()

  const upsert = (entry) => {
    if (!entry?.senderId) return
    const existing = merged.get(entry.senderId)
    if (!existing) {
      merged.set(entry.senderId, { ...entry })
      return
    }
    merged.set(entry.senderId, {
      ...existing,
      ...entry,
      id: entry.id ?? existing.id,
      sender: entry.sender || existing.sender,
      message: entry.message || existing.message,
      time: entry.time || existing.time,
      isRead: existing.isRead || entry.isRead,
    })
  }

  pendingFromConversations.forEach(upsert)
  pendingFromChat.forEach(upsert)
  lessonNotifs.value.forEach(upsert)

  return [...merged.values()]
})

const unreadCount = computed(() => notificationsToShow.value.length)

function slotLabelsFromMasks(masks) {
  const dayKeys = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela']
  const labels = []
  if (!Array.isArray(masks)) return labels
  for (let dayIndex = 0; dayIndex < masks.length; dayIndex++) {
    const mask = masks[dayIndex]
    if (typeof mask === 'number' && mask > 0) {
      for (let hour = 0; hour < 24; hour++) {
        if (mask & (1 << hour)) {
          labels.push({ day: dayKeys[dayIndex], time: `${String(hour).padStart(2, '0')}:00` })
        }
      }
    }
  }
  return labels
}

function formatLessonDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function fetchUpcomingLessons() {
  if (!user.value?.id) return
  upcomingLoading.value = true
  upcomingError.value = ''

  const column = isTutorAccount.value ? 'tutor_id' : 'student_id'
  const { data, error } = await supabase
    .from('lesson_requests')
    .select('*')
    .eq(column, user.value.id)
    .eq('status', 'approved')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Failed to fetch upcoming lessons:', error)
    upcomingError.value = 'Nie udało się wczytać lekcji.'
    upcomingLessons.value = []
    upcomingLoading.value = false
    return
  }

  upcomingLessons.value = (data || []).filter((row) => row.student_id !== row.tutor_id)
  await hydrateOtherUsers(upcomingLessons.value.map((row) => row))
  upcomingLoading.value = false
}

async function hydrateOtherUsers(rows) {
  const otherIds = new Set()
  for (const row of rows) {
    otherIds.add(isTutorAccount.value ? row.student_id : row.tutor_id)
  }
  if (!otherIds.size) return

  const { data: profiles, error } = await supabase
    .from('users')
    .select('id, auth_id, nickname, name, surname, profile_picture, tutor_post')
    .in('auth_id', [...otherIds])
  if (error) return

  const map = { ...otherUsers.value }
  for (const profile of profiles || []) {
    map[profile.auth_id] = profile
  }
  otherUsers.value = map
}

async function fetchLessonNotifications() {
  if (!user.value?.id) return
  const column = isTutorAccount.value ? 'tutor_id' : 'student_id'
  const { data, error } = await supabase
    .from('lesson_requests')
    .select('*')
    .eq(column, user.value.id)
    .in('status', isTutorAccount.value ? ['pending'] : ['approved', 'rejected'])
    .order('created_at', { ascending: false })

  if (error || !data) {
    lessonNotifs.value = []
    return
  }

  const filtered = data.filter((row) => row.student_id !== row.tutor_id)
  await hydrateOtherUsers(filtered)

  lessonNotifs.value = filtered.map((row) => {
    const otherId = isTutorAccount.value ? row.student_id : row.tutor_id
    const profile = otherUsers.value[otherId]
    const name = getDisplayName(profile)
    const slots = slotLabelsFromMasks(row.requested_slots)
    const slotStr = slots
      .slice(0, 2)
      .map((slot) => `${slot.day} ${slot.time}`)
      .join(', ')
    const extra = slots.length > 2 ? '…' : ''

    let message = ''
    if (isTutorAccount.value) {
      message = `Nowa prośba o lekcję od ${name}${slotStr ? ` (${slotStr}${extra})` : ''}`
    } else if (row.status === 'approved') {
      message = `${name} zaakceptował Twoją prośbę o lekcję${slotStr ? ` (${slotStr}${extra})` : ''}`
    } else if (row.status === 'rejected') {
      message = `${name} odrzucił Twoją prośbę o lekcję`
    }

    return {
      id: `lesson-${row.id}`,
      senderId: otherId,
      sender: name,
      message,
      time: row.created_at ? new Date(row.created_at).toLocaleDateString('pl-PL') : '',
      isRead: seenLessonNotifIds.value.has(String(row.id)),
    }
  })
}

function getOtherName(entry) {
  const authId = isTutorAccount.value ? entry.student_id : entry.tutor_id
  const profile = otherUsers.value[authId]
  if (!profile) return 'Nieznany użytkownik'
  return profile.nickname || [profile.name, profile.surname].filter(Boolean).join(' ') || 'Nieznany'
}

function getOtherSubject(entry) {
  const authId = isTutorAccount.value ? entry.student_id : entry.tutor_id
  const tutorPost = otherUsers.value[authId]?.tutor_post
  if (!tutorPost) return ''
  const offer = Array.isArray(tutorPost) ? tutorPost[0] || {} : tutorPost
  return offer?.subject || ''
}

function getOtherAvatarLetter(entry) {
  return getOtherName(entry).charAt(0).toUpperCase() || '?'
}

function markLessonSeen(rawId) {
  seenLessonNotifIds.value.add(String(rawId))
  persistSeenIds()
  lessonNotifs.value = lessonNotifs.value.map((notif) =>
    notif.id === `lesson-${rawId}` ? { ...notif, isRead: true } : notif,
  )
}

function handleNotificationClick(notificationId, senderId) {
  if (notificationId && notificationId.startsWith('lesson-')) {
    markLessonSeen(notificationId.replace('lesson-', ''))
    router.push({ query: { ...route.query, panel: 'calendar' } })
    return
  }
  openChatWithUser(senderId)
  if (notificationId) markNotificationRead(notificationId)
}

function handleNotificationKeydown(event, notificationId, senderId) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    handleNotificationClick(notificationId, senderId)
  }
}

function goToCalendar() {
  router.push({ query: { ...route.query, panel: 'calendar' } })
}

function retryUpcoming() {
  fetchUpcomingLessons()
  fetchLessonNotifications()
}

watch(
  [() => user.value?.id, isTutorAccount],
  ([userId]) => {
    if (!userId) {
      upcomingLessons.value = []
      lessonNotifs.value = []
      return
    }
    fetchUpcomingLessons()
    fetchLessonNotifications()
  },
  { immediate: true },
)
</script>

<template>
  <div class="home-shell">
    <div class="dashboard-top">
      <div>
        <p class="dashboard-welcome">Witamy w KORKER</p>
        <h1 class="dashboard-title">Znajdź korepetytora w kilka sekund</h1>
      </div>
      <AppIcon name="school" :size="48" class="dashboard-hero-icon" />
    </div>

    <div class="dashboard-panels">
      <section class="dashboard-panel lessons-panel" aria-labelledby="lessons-heading">
        <div class="panel-header">
          <div class="panel-text-block">
            <h2 id="lessons-heading" class="panel-label">Najbliższe lekcje</h2>
            <span class="panel-value">Sprawdź nadchodzące spotkania</span>
          </div>
          <button
            v-if="upcomingLessons.length"
            class="panel-link"
            type="button"
            @click="goToCalendar"
          >
            Wszystkie
            <AppIcon name="arrow_forward" :size="18" />
          </button>
        </div>

        <div class="panel-content-window">
          <div
            v-if="upcomingLoading"
            class="skeleton-stack"
            role="status"
            aria-label="Ładowanie lekcji"
          >
            <div class="skeleton-line wide"></div>
            <div class="skeleton-line"></div>
            <div class="skeleton-line short"></div>
          </div>
          <div v-else-if="upcomingError" class="notifications-empty">
            <AppIcon name="refresh" :size="32" />
            <p>{{ upcomingError }}</p>
            <button class="btn btn-secondary btn-sm" type="button" @click="retryUpcoming">
              Spróbuj ponownie
            </button>
          </div>
          <div v-else-if="upcomingLessons.length === 0" class="empty-state">
            <AppIcon name="calendar_month" :size="40" />
            <p>Brak nadchodzących lekcji</p>
          </div>
          <ul v-else class="home-lessons-list">
            <li v-for="lesson in upcomingLessons" :key="lesson.id" class="home-lesson">
              <div class="hl-avatar" aria-hidden="true">{{ getOtherAvatarLetter(lesson) }}</div>
              <div class="hl-body">
                <div class="hl-top">
                  <strong class="hl-name">{{ getOtherName(lesson) }}</strong>
                  <span v-if="getOtherSubject(lesson)" class="hl-subject">{{
                    getOtherSubject(lesson)
                  }}</span>
                </div>
                <div class="hl-slots">
                  <span
                    v-for="slot in slotLabelsFromMasks(lesson.requested_slots)"
                    :key="slot.day + slot.time"
                    class="hl-chip"
                  >
                    {{ slot.day }}, {{ slot.time }}
                  </span>
                </div>
                <span v-if="formatLessonDate(lesson.created_at)" class="hl-date">{{
                  formatLessonDate(lesson.created_at)
                }}</span>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section
        class="dashboard-panel panel-secondary notifications-panel"
        aria-labelledby="notif-heading"
      >
        <div class="panel-header">
          <div class="panel-text-block">
            <h2 id="notif-heading" class="panel-label">Powiadomienia</h2>
            <span class="panel-value">
              {{ unreadCount > 0 ? `${unreadCount} nowe` : 'Brak nowych' }}
            </span>
          </div>
          <span v-if="unreadCount > 0" class="notif-badge">{{ unreadCount }}</span>
        </div>

        <div class="panel-content-window">
          <div v-if="notificationsToShow.length === 0" class="empty-state">
            <AppIcon name="mark_email_read" :size="40" />
            <p>Brak nowych powiadomień</p>
          </div>

          <ul v-else class="notifications-list">
            <li
              v-for="notif in notificationsToShow"
              :key="notif.id"
              class="unread"
              role="button"
              tabindex="0"
              @click.stop="handleNotificationClick(notif.id, notif.senderId)"
              @keydown="handleNotificationKeydown($event, notif.id, notif.senderId)"
            >
              <div class="notif-status-dot" aria-hidden="true"></div>
              <div class="notif-info">
                <p class="notif-text">{{ notif.sender }}: {{ notif.message }}</p>
                <span class="notif-time">{{ notif.time }}</span>
              </div>
            </li>
          </ul>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.home-shell {
  display: grid;
  gap: 26px;
  width: 100%;
  min-height: calc(100vh - 220px);
  padding-bottom: 10px;
}

.dashboard-top {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  align-items: center;
  min-height: 200px;
  padding: 36px;
  background: var(--surface-strong);
  border-radius: var(--radius);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
}

.dashboard-hero-icon {
  color: var(--accent-strong);
  opacity: 0.8;
}

.dashboard-welcome {
  margin: 0 0 10px;
  color: var(--accent-strong);
  font-size: 0.9rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.24em;
}

.dashboard-title {
  margin: 0;
  font-size: clamp(2rem, 3vw, 3.2rem);
  line-height: 1.05;
  color: var(--text-strong);
  letter-spacing: -0.02em;
}

.dashboard-panels {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}

.dashboard-panel {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-strong);
  padding: 22px 24px;
  color: var(--text);
  text-align: left;
  box-shadow: var(--shadow-soft);
  min-height: 260px;
  height: 100%;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  width: 100%;
  flex-shrink: 0;
}

.panel-text-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  width: 100%;
  text-align: left;
}

.panel-label {
  margin: 0;
  font-size: 0.92rem;
  font-weight: 800;
  color: var(--accent-strong);
  text-transform: uppercase;
  letter-spacing: 0.1em;
}

.panel-value {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--text-muted);
}

.panel-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  padding: 4px 8px;
  border: none;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--accent-strong);
  font-size: 0.85rem;
  font-weight: 700;
  cursor: pointer;
  flex-shrink: 0;
}

.panel-link:hover {
  background: var(--surface-hover);
}

.notif-badge {
  background: var(--danger);
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  display: inline-flex;
  justify-content: center;
  align-items: center;
  flex-shrink: 0;
}

.panel-content-window {
  flex: 1;
  min-height: 0;
  width: 100%;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-soft);
  background: var(--surface-strong);
  padding: 4px 0;
  overflow: hidden;
  margin-top: 2px;
}

.notifications-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 100%;
  overflow-y: auto;
  background: transparent;
}

.notifications-list li {
  display: flex;
  gap: 12px;
  padding: 16px 20px;
  cursor: pointer;
  border-bottom: 1px solid var(--border-soft);
  transition: background var(--motion-fast) ease;
}

.notifications-list li:hover,
.notifications-list li:focus-visible {
  background: var(--surface-hover);
}

.notifications-list li.unread {
  background: var(--accent-soft);
}

.notif-status-dot {
  width: 10px;
  height: 10px;
  background: var(--accent-strong);
  border-radius: 50%;
  margin-top: 6px;
  flex-shrink: 0;
}

.notif-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.notif-text {
  margin: 0;
  font-size: 0.95rem;
  color: var(--text);
  font-weight: 600;
  line-height: 1.5;
}

.notif-time {
  font-size: 0.85rem;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-lessons-list {
  display: flex;
  flex-direction: column;
  list-style: none;
  margin: 0;
  padding: 8px 10px 10px;
  max-height: 320px;
  overflow-y: auto;
  gap: 8px;
}

.home-lesson {
  display: flex;
  gap: 12px;
  padding: 14px;
  border-radius: var(--radius-sm);
  background: var(--accent-soft);
  border: 1px solid var(--border-soft);
}

.hl-avatar {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-contrast);
  font-weight: 800;
  flex-shrink: 0;
}

.hl-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.hl-top {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.hl-name {
  font-size: 1rem;
  font-weight: 800;
  color: var(--text);
}

.hl-subject {
  font-size: 0.85rem;
  color: var(--accent-strong);
  font-weight: 600;
}

.hl-slots {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.hl-chip {
  display: inline-flex;
  align-items: center;
  background: var(--accent);
  color: var(--accent-contrast);
  padding: 3px 10px;
  border-radius: var(--radius-xs);
  font-size: 0.78rem;
  font-weight: 700;
}

.hl-date {
  font-size: 0.78rem;
  color: var(--text-muted);
  font-weight: 500;
}

.notifications-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 100%;
  padding: 24px;
  text-align: center;
  color: var(--text-muted);
  font-size: 0.95rem;
}

.notifications-empty p {
  margin: 0;
}

.skeleton-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 20px;
}

.skeleton-line {
  height: 14px;
  border-radius: var(--radius-pill);
  background: linear-gradient(
    90deg,
    var(--surface-muted) 25%,
    var(--surface-hover) 37%,
    var(--surface-muted) 63%
  );
  background-size: 400% 100%;
  animation: shimmer 1.4s ease infinite;
}

.skeleton-line.wide {
  width: 80%;
}

.skeleton-line.short {
  width: 45%;
}

@keyframes shimmer {
  0% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0 50%;
  }
}

@media (max-width: 900px) {
  .home-shell {
    gap: 16px;
    padding-bottom: 0;
  }

  .dashboard-top {
    min-height: 160px;
    padding: 22px 18px;
  }

  .dashboard-title {
    font-size: clamp(1.5rem, 5vw, 2.1rem);
  }

  .dashboard-hero-icon {
    display: none;
  }

  .dashboard-panels {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .dashboard-panel {
    min-height: auto;
    padding: 16px 16px 12px;
  }

  .notifications-list li {
    padding: 14px 16px;
  }
}
</style>
