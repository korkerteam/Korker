<script setup>
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { supabase } from '@/lib/supabase.js'
import { useAuth } from '@/composables/useAuth.js'
import { useRouter } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import LoadingBox from '@/components/LoadingBox.vue'
import {
  notifyLessonApproved,
  notifyLessonRejected,
  notifyLessonCancelled,
} from '@/services/emailNotifications.js'

const props = defineProps({
  isTutorAccount: { type: Boolean, default: false },
  resetKey: { type: Number, default: 0 },
})

const { isAuthenticated, openAuthModal, user } = useAuth()
const router = useRouter()

const lessonRequests = ref([])
const userCache = ref({})
const loadingRequests = ref(false)
const requestError = ref('')
const dayKeys = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela']
const dayAbbr = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd']
const gridHours = Array.from({ length: 24 }, (_, i) => i)
const selectedSlot = ref(null)
const showCancelConfirm = ref(false)
const confirmButton = ref(null)
const emailCache = new Map()

function getMonday(date) {
  const d = new Date(date)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  d.setHours(0, 0, 0, 0)
  return d
}

const currentWeekStart = ref(getMonday(new Date()))

const weekLabel = computed(() => {
  const start = currentWeekStart.value
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  const fmtShort = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' })
  const fmtYear = new Intl.DateTimeFormat('pl-PL', { year: 'numeric' })
  return `${fmtShort.format(start)} – ${fmtShort.format(end)} ${fmtYear.format(end)}`
})

const pendingRequests = computed(() =>
  props.isTutorAccount ? lessonRequests.value.filter((r) => r.status === 'pending') : [],
)
const approvedRequests = computed(() => lessonRequests.value.filter((r) => r.status === 'approved'))

const cellRequests = computed(() => {
  const map = new Map()
  for (const req of lessonRequests.value) {
    if (!['pending', 'approved'].includes(req.status)) continue
    const masks = req.requested_slots
    if (!Array.isArray(masks)) continue
    for (let dayIndex = 0; dayIndex < masks.length; dayIndex++) {
      const mask = masks[dayIndex]
      if (typeof mask !== 'number' || mask <= 0) continue
      for (let hour = 0; hour < 24; hour++) {
        if (mask & (1 << hour)) {
          const key = `${dayIndex}-${hour}`
          const existing = map.get(key)
          if (!existing || (existing.status === 'approved' && req.status === 'pending')) {
            map.set(key, { request: req, status: req.status })
          }
        }
      }
    }
  }
  return map
})

function slotLabelsFromMasks(masks) {
  const labels = []
  if (!Array.isArray(masks)) return labels
  masks.forEach((mask, dayIndex) => {
    if (typeof mask !== 'number' || mask <= 0) return
    for (let hour = 0; hour < 24; hour++) {
      if (mask & (1 << hour)) {
        labels.push({
          day: dayAbbr[dayIndex],
          time: `${String(hour).padStart(2, '0')}:00`,
        })
      }
    }
  })
  return labels
}

function cellClass(dayIndex, hour) {
  const entry = cellRequests.value.get(`${dayIndex}-${hour}`)
  if (!entry) return ''
  return entry.status === 'pending' ? 'tt-pending' : 'tt-approved'
}

function cellTitle(dayIndex, hour) {
  const entry = cellRequests.value.get(`${dayIndex}-${hour}`)
  if (!entry) return ''
  return getOtherName(entry.request)
}

function cellLabel(dayIndex, hour) {
  const entry = cellRequests.value.get(`${dayIndex}-${hour}`)
  const slot = `${dayKeys[dayIndex]} ${String(hour).padStart(2, '0')}:00`
  if (!entry) return `${slot} — brak wizyty`
  const status = entry.status === 'approved' ? 'zaakceptowana' : 'oczekująca'
  return `${slot} — ${status} wizyta z ${getOtherName(entry.request)}`
}

function cellClick(dayIndex, hour) {
  const entry = cellRequests.value.get(`${dayIndex}-${hour}`)
  if (!entry) return
  selectedSlot.value = { request: entry.request, dayIndex, hour }
}

function onCellKeydown(event, dayIndex, hour) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    cellClick(dayIndex, hour)
  }
}

function closeDetail() {
  selectedSlot.value = null
}

function getOtherName(entry) {
  if (!entry) return ''
  const authId = props.isTutorAccount ? entry.student_id : entry.tutor_id
  const profile = userCache.value[authId]
  if (!profile) return 'Nieznany użytkownik'
  return profile.nickname || [profile.name, profile.surname].filter(Boolean).join(' ') || 'Nieznany'
}

function getOtherFullName(entry) {
  const authId = props.isTutorAccount ? entry.student_id : entry.tutor_id
  const profile = userCache.value[authId]
  if (!profile) return ''
  return [profile.name, profile.surname].filter(Boolean).join(' ')
}

function getOtherProfile(entry) {
  const authId = props.isTutorAccount ? entry.student_id : entry.tutor_id
  return userCache.value[authId] || null
}

function getOtherSubject(entry) {
  const tutorPost = getOtherProfile(entry)?.tutor_post
  if (!tutorPost) return ''
  const offer = Array.isArray(tutorPost) ? tutorPost[0] || {} : tutorPost
  return offer?.subject || ''
}

async function getOtherEmail(authId) {
  if (!authId) return null
  if (emailCache.has(authId)) return emailCache.get(authId)
  const promise = supabase
    .rpc('get_user_email', { target_id: authId })
    .then(({ data }) => data || null)
    .catch(() => null)
  emailCache.set(authId, promise)
  return promise
}

function getSlotStr(request) {
  return slotLabelsFromMasks(request.requested_slots)
    .slice(0, 2)
    .map((slot) => `${slot.day} ${slot.time}`)
    .join(', ')
}

function getRequestSlots(entry) {
  return slotLabelsFromMasks(entry.requested_slots)
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function acceptSlot() {
  if (!selectedSlot.value) return
  const { request } = selectedSlot.value
  requestError.value = ''
  const { error } = await supabase
    .from('lesson_requests')
    .update({ status: 'approved', updated_at: new Date().toISOString() })
    .eq('id', request.id)
  if (error) {
    requestError.value = 'Nie udało się zaakceptować lekcji.'
    return
  }
  await fetchLessonRequests()

  const studentEmail = await getOtherEmail(request.student_id)
  if (studentEmail) {
    notifyLessonApproved(studentEmail, user.value?.email || 'Korepetytor', getSlotStr(request))
  }
}

async function rejectSlot() {
  if (!selectedSlot.value) return
  const { request } = selectedSlot.value
  requestError.value = ''
  const { error } = await supabase
    .from('lesson_requests')
    .update({ status: 'rejected', updated_at: new Date().toISOString() })
    .eq('id', request.id)
  if (error) {
    requestError.value = 'Nie udało się odrzucić lekcji.'
    return
  }
  selectedSlot.value = null
  await fetchLessonRequests()

  const studentEmail = await getOtherEmail(request.student_id)
  if (studentEmail) {
    notifyLessonRejected(studentEmail, user.value?.email || 'Korepetytor')
  }
}

function cancelApprovedSlot() {
  if (!selectedSlot.value) return
  showCancelConfirm.value = true
  nextTick(() => confirmButton.value?.focus())
}

async function confirmCancelLesson() {
  if (!selectedSlot.value) return
  const { request } = selectedSlot.value
  requestError.value = ''
  const { error } = await supabase
    .from('lesson_requests')
    .update({ status: 'rejected', updated_at: new Date().toISOString() })
    .eq('id', request.id)
  if (error) {
    console.error('Failed to cancel lesson:', error)
    showCancelConfirm.value = false
    requestError.value = 'Nie udało się anulować lekcji. Spróbuj ponownie później.'
    return
  }
  lessonRequests.value = lessonRequests.value.filter((row) => row.id !== request.id)
  selectedSlot.value = null
  showCancelConfirm.value = false

  const otherId = props.isTutorAccount ? request.student_id : request.tutor_id
  const otherEmail = await getOtherEmail(otherId)
  if (otherEmail) notifyLessonCancelled(otherEmail, user.value?.email || 'Korker')
}

function dismissCancelConfirm() {
  showCancelConfirm.value = false
}

function openProfile(request) {
  const otherId = props.isTutorAccount ? request.student_id : request.tutor_id
  const profile = userCache.value[otherId]
  const identifier = profile?.nickname || otherId
  if (identifier) router.push(`/user/${encodeURIComponent(identifier)}`)
}

async function fetchLessonRequests() {
  if (!user.value) return
  loadingRequests.value = true
  requestError.value = ''
  const column = props.isTutorAccount ? 'tutor_id' : 'student_id'
  const { data, error } = await supabase
    .from('lesson_requests')
    .select('*')
    .eq(column, user.value.id)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Failed to fetch lesson requests:', error)
    requestError.value = 'Nie udało się wczytać lekcji.'
    lessonRequests.value = []
    loadingRequests.value = false
    return
  }

  lessonRequests.value = (data || []).filter((row) => row.student_id !== row.tutor_id)
  const otherIds = new Set()
  for (const row of lessonRequests.value) {
    otherIds.add(props.isTutorAccount ? row.student_id : row.tutor_id)
  }

  if (otherIds.size > 0) {
    const { data: profiles } = await supabase
      .from('users')
      .select('id, auth_id, nickname, name, surname, profile_picture, tutor_post')
      .in('auth_id', [...otherIds])
    const map = { ...userCache.value }
    for (const profile of profiles || []) map[profile.auth_id] = profile
    userCache.value = map
  }
  loadingRequests.value = false
}

watch(
  [() => user.value?.id, () => props.isTutorAccount],
  ([userId]) => {
    if (userId) fetchLessonRequests()
  },
  { immediate: true },
)

watch(
  () => props.resetKey,
  () => {
    selectedSlot.value = null
    if (user.value) fetchLessonRequests()
  },
)

let realtimeChannel = null

function setupRealtime() {
  if (realtimeChannel || !user.value) return
  realtimeChannel = supabase
    .channel('calendar-lesson-requests')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'lesson_requests' }, () => {
      if (user.value) fetchLessonRequests()
    })
    .subscribe()
}

watch(
  () => user.value?.id,
  (userId) => {
    if (userId) setupRealtime()
  },
)

onMounted(() => {
  setupRealtime()
})

onUnmounted(() => {
  if (realtimeChannel) {
    supabase.removeChannel(realtimeChannel)
    realtimeChannel = null
  }
})
</script>

<template>
  <section class="calendar-view-simple">
    <div v-if="!isAuthenticated" class="auth-required-card">
      <AppIcon name="calendar_month" :size="44" />
      <h3>Aby korzystać z kalendarza</h3>
      <p>Zarejestruj konto lub zaloguj się, żeby zapisywać i przeglądać swoje lekcje.</p>
      <div class="auth-actions">
        <button class="btn btn-primary" type="button" @click="openAuthModal('login')">
          <AppIcon name="login" :size="20" />
          Zaloguj się
        </button>
        <button class="btn btn-secondary" type="button" @click="openAuthModal('signup')">
          Zarejestruj się
        </button>
      </div>
    </div>

    <div v-else class="calendar-body">
      <div class="card card-left">
        <div class="calendar-head">
          <h2 class="calendar-title">Kalendarz</h2>
          <span class="week-label">{{ weekLabel }}</span>
        </div>
        <div class="cal-legend">
          <span class="legend-item">
            <span class="legend-dot approved-dot"></span>
            Zaakceptowane ({{ approvedRequests.length }})
          </span>
          <span class="legend-item">
            <span class="legend-dot pending-dot"></span>
            Oczekujące ({{ pendingRequests.length }})
          </span>
        </div>

        <p v-if="requestError" class="calendar-error" role="alert">
          {{ requestError }}
          <button class="btn btn-secondary btn-sm" type="button" @click="fetchLessonRequests">
            <AppIcon name="refresh" :size="16" />
            Odśwież
          </button>
        </p>

        <LoadingBox
          v-if="loadingRequests && !lessonRequests.length"
          label="Ładowanie kalendarza"
          min-height="260px"
        />
        <div v-else class="tt-grid-wrap">
          <div class="tt-grid" role="grid" aria-label="Tygodniowy kalendarz lekcji">
            <div class="tt-corner" aria-hidden="true"></div>
            <div v-for="d in dayAbbr" :key="d" class="tt-day-header" role="columnheader">
              {{ d }}
            </div>
            <template v-for="hour in gridHours" :key="hour">
              <div class="tt-time-label" role="rowheader">
                {{ String(hour).padStart(2, '0') }}:00
              </div>
              <div
                v-for="(d, di) in dayKeys"
                :key="`${d}-${hour}`"
                class="tt-cell"
                :class="cellClass(di, hour)"
                :role="cellClass(di, hour) ? 'button' : undefined"
                :tabindex="cellClass(di, hour) ? 0 : -1"
                :aria-label="cellLabel(di, hour)"
                :title="cellTitle(di, hour)"
                @click="cellClick(di, hour)"
                @keydown="onCellKeydown($event, di, hour)"
              >
                <span class="tt-cell-name" aria-hidden="true">{{ cellTitle(di, hour) }}</span>
              </div>
            </template>
          </div>
        </div>
      </div>

      <div class="card card-right">
        <template v-if="selectedSlot">
          <div class="detail-panel-header">
            <h3 class="detail-panel-title">Szczegóły</h3>
            <button
              class="detail-close"
              type="button"
              aria-label="Zamknij szczegóły"
              @click="closeDetail"
            >
              <AppIcon name="close" :size="20" />
            </button>
          </div>

          <div class="detail-person">
            <img
              v-if="getOtherProfile(selectedSlot.request)?.profile_picture"
              :src="getOtherProfile(selectedSlot.request).profile_picture"
              class="detail-avatar"
              alt=""
            />
            <div v-else class="detail-avatar detail-avatar-placeholder">
              {{ (getOtherName(selectedSlot.request) || '?')[0] }}
            </div>
            <div class="detail-person-info">
              <span class="detail-name">{{ getOtherName(selectedSlot.request) }}</span>
              <span v-if="getOtherFullName(selectedSlot.request)" class="detail-fullname">
                {{ getOtherFullName(selectedSlot.request) }}
              </span>
            </div>
          </div>

          <span
            class="detail-badge"
            :class="selectedSlot.request.status === 'approved' ? 'badge-approved' : 'badge-pending'"
          >
            <AppIcon
              :name="selectedSlot.request.status === 'approved' ? 'check_circle' : 'schedule'"
              :size="14"
            />
            {{ selectedSlot.request.status === 'approved' ? 'Zaakceptowano' : 'Oczekuje' }}
          </span>

          <div class="detail-section">
            <div class="detail-section-title">Godziny</div>
            <div class="detail-slots">
              <span
                v-for="(slot, index) in getRequestSlots(selectedSlot.request)"
                :key="index"
                class="detail-slot-chip"
              >
                <AppIcon name="schedule" :size="14" />
                {{ slot.day }}, {{ slot.time }}
              </span>
            </div>
          </div>

          <div v-if="getOtherSubject(selectedSlot.request)" class="detail-section">
            <div class="detail-section-title">Przedmiot</div>
            <p class="detail-subject">{{ getOtherSubject(selectedSlot.request) }}</p>
          </div>

          <div class="detail-section">
            <div class="detail-section-title">Informacje</div>
            <p class="detail-meta">Utworzono: {{ formatDate(selectedSlot.request.created_at) }}</p>
          </div>

          <p v-if="requestError" class="calendar-error" role="alert">{{ requestError }}</p>

          <div class="detail-actions">
            <template v-if="selectedSlot.request.status === 'pending' && isTutorAccount">
              <button class="btn btn-primary action-btn" type="button" @click="acceptSlot">
                <AppIcon name="check" :size="18" />
                Akceptuj
              </button>
              <button class="btn btn-secondary action-btn" type="button" @click="rejectSlot">
                <AppIcon name="close" :size="18" />
                Odrzuć
              </button>
            </template>
            <template v-else-if="selectedSlot.request.status === 'pending' && !isTutorAccount">
              <button
                class="btn btn-secondary action-btn"
                type="button"
                @click="openProfile(selectedSlot.request)"
              >
                <AppIcon name="person" :size="18" />
                Pokaż profil
              </button>
              <button class="btn btn-danger action-btn" type="button" @click="cancelApprovedSlot">
                <AppIcon name="event_busy" :size="18" />
                Anuluj lekcję
              </button>
            </template>
            <template v-else-if="selectedSlot.request.status === 'approved'">
              <button
                class="btn btn-secondary action-btn"
                type="button"
                @click="openProfile(selectedSlot.request)"
              >
                <AppIcon name="person" :size="18" />
                Pokaż profil
              </button>
              <button class="btn btn-danger action-btn" type="button" @click="cancelApprovedSlot">
                <AppIcon name="event_busy" :size="18" />
                Anuluj lekcję
              </button>
            </template>
          </div>
        </template>

        <template v-else>
          <div class="detail-panel-header">
            <h3 class="detail-panel-title">Szczegóły</h3>
          </div>
          <div class="empty-state detail-empty">
            <AppIcon name="touch_app" :size="36" />
            <p>Kliknij wizytę w kalendarzu, aby zobaczyć szczegóły.</p>
          </div>
        </template>
      </div>
    </div>

    <Teleport to="body">
      <div
        v-if="showCancelConfirm"
        class="cancel-confirm-backdrop"
        @click.self="dismissCancelConfirm"
        @keydown.esc="dismissCancelConfirm"
      >
        <div
          class="cancel-confirm-card"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cancel-title"
          aria-describedby="cancel-text"
        >
          <AppIcon name="event_busy" :size="36" class="cancel-icon" />
          <h3 id="cancel-title" class="cancel-confirm-title">Anuluj lekcję</h3>
          <p id="cancel-text" class="cancel-confirm-text">
            Na pewno chcesz anulować tę lekcję? Tej operacji nie można cofnąć.
          </p>
          <div class="cancel-confirm-actions">
            <button
              class="btn btn-secondary cancel-confirm-btn"
              type="button"
              @click="dismissCancelConfirm"
            >
              Zostaw
            </button>
            <button
              ref="confirmButton"
              class="btn btn-danger cancel-confirm-btn"
              type="button"
              @click="confirmCancelLesson"
            >
              Anuluj lekcję
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.calendar-view-simple {
  width: 100%;
}

.auth-required-card {
  width: min(100%, 560px);
  margin: 0 auto;
  padding: 28px;
  border-radius: var(--radius);
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.auth-required-card .material-symbols-rounded {
  color: var(--accent-strong);
}

.auth-required-card h3 {
  margin: 0;
  color: var(--text);
  font-size: 1.3rem;
}

.auth-required-card p {
  margin: 0 0 14px;
  color: var(--text-muted);
  line-height: 1.6;
}

.auth-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}

.card {
  background: var(--surface-strong);
  border-radius: var(--radius);
  padding: 20px;
  box-shadow: var(--shadow-soft);
  border: 1px solid var(--border);
  color: var(--text);
}

.calendar-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.calendar-title {
  margin: 0 0 12px;
  font-size: 1.2rem;
  font-weight: 800;
}

.week-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--text-muted);
}

.cal-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 10px;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.legend-dot {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  flex-shrink: 0;
}

.approved-dot {
  background: var(--success);
}

.pending-dot {
  background: var(--warning);
}

.calendar-error {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin: 0 0 10px;
  padding: 8px 12px;
  border-radius: var(--radius-xs);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 0.85rem;
  font-weight: 600;
}

.calendar-body {
  display: flex;
  justify-content: center;
  gap: 16px;
}

.card-left {
  min-width: 0;
  flex: 1 1 auto;
}

.card-right {
  width: 340px;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 14px;
  align-self: flex-start;
  position: sticky;
  top: 20px;
}

.tt-grid-wrap {
  border: 1px solid var(--border);
  border-radius: var(--radius-xs);
  overflow: auto;
  max-height: 60vh;
}

.tt-grid {
  display: grid;
  grid-template-columns: 40px repeat(7, minmax(34px, 1fr));
  grid-template-rows: 24px repeat(24, 24px);
  gap: 1px;
  padding: 3px;
  background: var(--surface-muted);
  min-width: 400px;
}

.tt-day-header {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  font-weight: 700;
  color: var(--text);
  text-transform: uppercase;
  background: var(--surface-strong);
  border-radius: 2px;
}

.tt-time-label {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  font-weight: 600;
  color: var(--text-muted);
}

.tt-cell {
  border-radius: 3px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  min-width: 0;
  min-height: 0;
  position: relative;
  overflow: hidden;
}

.tt-cell.tt-pending {
  background: var(--warning);
  border-color: var(--warning);
  cursor: pointer;
}

.tt-cell.tt-approved {
  background: var(--success);
  border-color: var(--success);
  cursor: pointer;
}

.tt-cell:focus-visible {
  outline: 2px solid var(--accent-strong);
  outline-offset: 1px;
  box-shadow: var(--focus-ring);
}

.tt-cell-name {
  display: block;
  font-size: 8px;
  font-weight: 700;
  color: #ffffff;
  text-align: center;
  line-height: 22px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 0 2px;
  pointer-events: none;
}

.detail-panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.detail-panel-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 800;
}

.detail-empty {
  padding: 24px 10px;
}

.detail-close {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  background: transparent;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  border-radius: 50%;
}

.detail-close:hover {
  background: var(--surface-hover);
}

.detail-person {
  display: flex;
  align-items: center;
  gap: 12px;
}

.detail-avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--surface-muted);
}

.detail-avatar-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.1rem;
  font-weight: 800;
  color: var(--text-muted);
}

.detail-person-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.detail-name {
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-fullname {
  font-size: 0.75rem;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.65rem;
  font-weight: 700;
  padding: 4px 8px;
  border-radius: var(--radius-pill);
  text-transform: uppercase;
  align-self: flex-start;
}

.badge-approved {
  background: var(--success-soft);
  color: var(--success);
}

.badge-pending {
  background: var(--warning-soft);
  color: var(--warning);
}

.detail-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.detail-section-title {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.detail-slots {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.detail-slot-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  border-radius: var(--radius-xs);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text);
}

.detail-subject {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text);
  padding: 8px 10px;
  background: var(--surface-muted);
  border-radius: var(--radius-xs);
}

.detail-meta {
  margin: 0;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.detail-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 4px;
}

.action-btn {
  flex: 1;
  min-width: 0;
}

@media (max-width: 900px) {
  .calendar-body {
    flex-direction: column;
  }

  .card-right {
    width: 100%;
    position: static;
  }

  .tt-grid-wrap {
    max-height: 50vh;
  }
}
</style>

<style>
.cancel-confirm-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(var(--overlay-blur));
}

.cancel-confirm-card {
  width: min(90vw, 400px);
  padding: 28px 24px 24px;
  background: var(--surface-strong);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  border: 1px solid var(--border);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.cancel-icon {
  color: var(--danger);
}

.cancel-confirm-title {
  margin: 0 0 6px;
  font-size: 1.15rem;
  font-weight: 800;
  color: var(--text);
}

.cancel-confirm-text {
  margin: 0 0 20px;
  font-size: 0.9rem;
  color: var(--text-muted);
  line-height: 1.5;
}

.cancel-confirm-actions {
  display: flex;
  gap: 10px;
  width: 100%;
}

.cancel-confirm-btn {
  flex: 1;
}
</style>
