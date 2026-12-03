<script setup>
import { ref, computed, inject, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { supabase } from '@/lib/supabase.js'
import LoadingBox from '@/components/LoadingBox.vue'
import AppIcon from '@/components/AppIcon.vue'
import { useAuth } from '@/composables/useAuth.js'
import { notifyLessonRequest } from '@/services/emailNotifications.js'

const emit = defineEmits(['show-teacher', 'remove-teacher'])
const props = defineProps({
  teachers: {
    type: Array,
    default: () => [],
  },
  isTutorAccount: {
    type: Boolean,
    default: false,
  },
})

const router = useRouter()
const route = useRoute()
const { isAuthenticated, openAuthModal, user } = useAuth()
const globalChat = inject('globalChat', null)

const selectedTeacher = ref(null)
const showTimetable = ref(false)
const timetableData = ref(null)
const timetableLoading = ref(false)
const timetableError = ref('')
const selectedSlots = ref(new Set())
const requestedSlots = ref(new Set())
const busySlots = ref(new Set())
const submitting = ref(false)
const deleting = ref(null)
const feedbackMessage = ref('')
const feedbackIsError = ref(false)
const dayKeys = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela']
const dayAbbr = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd']
const gridHours = Array.from({ length: 24 }, (_, i) => i)
let openRequestId = 0
let removeTimer = null

function slotLabel(hour) {
  return `${String(hour).padStart(2, '0')}:00-${String((hour + 1) % 24).padStart(2, '0')}:00`
}

function slotKey(day, hour) {
  return `${day}-${hour}`
}

function hasSlot(day, hour) {
  return timetableData.value?.[day]?.includes(slotLabel(hour))
}

function isSelected(day, hour) {
  return selectedSlots.value.has(slotKey(day, hour))
}

function isRequested(day, hour) {
  return requestedSlots.value.has(slotKey(day, hour))
}

function isBusy(day, hour) {
  return busySlots.value.has(slotKey(day, hour))
}

function cellDisabled(day, hour) {
  return !hasSlot(day, hour) || isRequested(day, hour) || isBusy(day, hour)
}

function cellLabel(day, hour) {
  const status = isBusy(day, hour)
    ? 'zajęte'
    : isRequested(day, hour)
      ? 'zarezerwowane'
      : isSelected(day, hour)
        ? 'wybrane'
        : hasSlot(day, hour)
          ? 'dostępne'
          : 'niedostępne'
  return `${day}, ${slotLabel(hour)} — ${status}`
}

function toggleSlot(day, hour) {
  if (cellDisabled(day, hour)) return
  const key = slotKey(day, hour)
  const next = new Set(selectedSlots.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  selectedSlots.value = next
}

function onCellKeydown(event, day, hour) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    toggleSlot(day, hour)
  }
}

function getTeacherIdentifier(teacher) {
  return teacher.nickname || teacher.auth_id || teacher.id
}

function tutorIdOf(teacher) {
  return teacher?.auth_id || teacher?.id || null
}

function masksToKeys(masks) {
  const keys = new Set()
  if (!Array.isArray(masks)) return keys
  masks.forEach((mask, dayIndex) => {
    if (typeof mask !== 'number' || mask <= 0) return
    for (let hour = 0; hour < 24; hour++) {
      if (mask & (1 << hour)) keys.add(slotKey(dayKeys[dayIndex], hour))
    }
  })
  return keys
}

function keysToMasks(keys) {
  const masks = dayKeys.map(() => 0)
  for (const key of keys) {
    const dashIndex = key.lastIndexOf('-')
    const day = key.slice(0, dashIndex)
    const hour = parseInt(key.slice(dashIndex + 1), 10)
    const dayIndex = dayKeys.indexOf(day)
    if (dayIndex !== -1 && hour >= 0 && hour < 24) masks[dayIndex] |= 1 << hour
  }
  return masks
}

async function openTimetable(teacher) {
  if (!teacher || timetableLoading.value) return
  const requestId = ++openRequestId
  selectedTeacher.value = teacher
  showTimetable.value = true
  timetableLoading.value = true
  timetableError.value = ''
  timetableData.value = null
  selectedSlots.value = new Set()
  requestedSlots.value = new Set()
  busySlots.value = new Set()
  feedbackMessage.value = ''
  router.replace({
    query: { ...route.query, panel: 'teachers', plan: getTeacherIdentifier(teacher) },
  })

  const tutorId = tutorIdOf(teacher)
  if (!tutorId) {
    timetableError.value = 'Nie udało się ustalić profilu nauczyciela.'
    timetableLoading.value = false
    return
  }

  const [tutorResult, requestsResult, busyResult] = await Promise.all([
    supabase.from('users').select('tutor_post').eq('id', teacher.id).maybeSingle(),
    user.value
      ? supabase
          .from('lesson_requests')
          .select('requested_slots')
          .eq('student_id', user.value.id)
          .eq('tutor_id', tutorId)
          .in('status', ['pending', 'approved'])
      : Promise.resolve({ data: [] }),
    supabase
      .from('lesson_requests')
      .select('requested_slots')
      .eq('tutor_id', tutorId)
      .eq('status', 'approved'),
  ])

  if (requestId !== openRequestId) return

  if (tutorResult.error) {
    timetableError.value = 'Nie udało się załadować planu zajęć.'
  } else if (tutorResult.data?.tutor_post) {
    const raw = tutorResult.data.tutor_post
    const first = Array.isArray(raw) ? raw[0] || {} : raw
    timetableData.value = first.weeklyAvailability || null
  } else {
    timetableData.value = null
  }

  if (requestsResult.data) {
    const requested = new Set()
    for (const req of requestsResult.data) {
      masksToKeys(req.requested_slots).forEach((key) => requested.add(key))
    }
    requestedSlots.value = requested
  }

  if (busyResult.data) {
    const busy = new Set()
    for (const req of busyResult.data) {
      masksToKeys(req.requested_slots).forEach((key) => busy.add(key))
    }
    busySlots.value = busy
  }

  timetableLoading.value = false
}

function closeTimetable() {
  openRequestId++
  showTimetable.value = false
  selectedTeacher.value = null
  timetableData.value = null
  timetableLoading.value = false
  timetableError.value = ''
  selectedSlots.value = new Set()
  requestedSlots.value = new Set()
  busySlots.value = new Set()
  feedbackMessage.value = ''
  router.replace({ query: { ...route.query, panel: 'teachers', plan: undefined } })
}

async function submitLessonRequest() {
  if (!user.value) {
    feedbackIsError.value = true
    feedbackMessage.value = 'Musisz być zalogowany, aby umówić lekcję.'
    return
  }
  if (selectedSlots.value.size === 0) {
    feedbackIsError.value = true
    feedbackMessage.value = 'Wybierz przynajmniej jeden termin z planu zajęć.'
    return
  }

  submitting.value = true
  feedbackMessage.value = ''

  try {
    const { data: existingRequests, error: existingError } = await supabase
      .from('lesson_requests')
      .select('requested_slots')
      .eq('student_id', user.value.id)
      .in('status', ['pending', 'approved'])

    if (existingError) throw existingError

    if (existingRequests?.length) {
      const bookedSlots = new Set()
      for (const req of existingRequests) {
        masksToKeys(req.requested_slots).forEach((key) => bookedSlots.add(key))
      }
      for (const key of selectedSlots.value) {
        if (bookedSlots.has(key)) {
          const dashIndex = key.lastIndexOf('-')
          const day = key.slice(0, dashIndex)
          const hour = key.slice(dashIndex + 1)
          feedbackIsError.value = true
          feedbackMessage.value = `Masz już zaplanowaną lekcję w ${day} o ${hour}:00. Wybierz inny termin.`
          return
        }
      }
    }

    const { error } = await supabase.from('lesson_requests').insert({
      student_id: user.value.id,
      tutor_id: tutorIdOf(selectedTeacher.value),
      requested_slots: keysToMasks(selectedSlots.value),
      status: 'pending',
    })

    if (error) throw error

    feedbackIsError.value = false
    feedbackMessage.value = 'Prośba o lekcję została wysłana!'
    const sentSlots = [...selectedSlots.value]
    for (const key of sentSlots) requestedSlots.value.add(key)
    selectedSlots.value = new Set()

    const tutorId = tutorIdOf(selectedTeacher.value)
    const { data: tutorEmail } = await supabase.rpc('get_user_email', { target_id: tutorId })
    if (tutorEmail) {
      const slotStr = sentSlots
        .map((key) => {
          const dashIndex = key.lastIndexOf('-')
          return `${key.slice(0, dashIndex)} ${key.slice(dashIndex + 1)}:00`
        })
        .slice(0, 2)
        .join(', ')
      notifyLessonRequest(tutorEmail, user.value?.email || 'Student', slotStr)
    }
  } catch (error) {
    console.error('Lesson request failed:', error)
    feedbackIsError.value = true
    feedbackMessage.value = 'Nie udało się wysłać prośby. Spróbuj ponownie.'
  } finally {
    submitting.value = false
  }
}

watch(
  () => [props.teachers, route.query.plan],
  ([teachers, planId]) => {
    if (planId && teachers?.length && !showTimetable.value) {
      const teacher = teachers.find((entry) => getTeacherIdentifier(entry) === planId)
      if (teacher) openTimetable(teacher)
    }
  },
  { immediate: true },
)

function getDisplayName(teacher, nameOrNickname = 'name') {
  if (!teacher) return ''
  if (nameOrNickname === 'nickname' && teacher.nickname) return teacher.nickname
  return (
    [teacher.name, teacher.surname].filter(Boolean).join(' ') || teacher.nickname || 'Korepetytor'
  )
}

const isMany = computed(() => (props.teachers || []).length > 5)

function getTeacherImage(teacher) {
  return teacher?.profile_picture || ''
}

function getFirstOffer(teacher) {
  const tutorPost = teacher?.tutor_post
  if (!tutorPost) return null
  return Array.isArray(tutorPost) ? tutorPost[0] || null : tutorPost
}

function getTeacherSubject(teacher) {
  return getFirstOffer(teacher)?.subject || ''
}

function getTeacherLevel(teacher) {
  return getFirstOffer(teacher)?.level || ''
}

function onShow(teacher) {
  emit('show-teacher', teacher)
}

function onRemove(teacher) {
  const id = tutorIdOf(teacher)
  if (!id || deleting.value) return
  deleting.value = id
  clearTimeout(removeTimer)
  removeTimer = setTimeout(() => {
    emit('remove-teacher', teacher)
    selectedTeacher.value = null
    deleting.value = null
  }, 400)
}

function openChat(teacher) {
  if (!teacher) return
  globalChat?.openChatWithUser?.(tutorIdOf(teacher))
}

function goToSearch() {
  router.push({ query: { ...route.query, panel: 'search' } })
}
</script>

<template>
  <section
    class="teacher-panel"
    :class="{ compact: isMany && !showTimetable, 'plan-full': showTimetable }"
  >
    <div v-if="!isAuthenticated" class="auth-required-card">
      <AppIcon name="group" :size="44" />
      <h3>Aby zobaczyć swoich nauczycieli</h3>
      <p>
        Zarejestruj konto lub zaloguj się, żeby przeglądać swoją listę nauczycieli i zarządzać nią.
      </p>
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

    <template v-else-if="!selectedTeacher">
      <div class="teacher-header">
        <h2>{{ props.isTutorAccount ? 'Moi studenci' : 'Moi nauczyciele' }}</h2>
        <button class="btn btn-secondary btn-sm" type="button" @click="goToSearch">
          <AppIcon name="search" :size="18" />
          Szukaj
        </button>
      </div>

      <div class="teacher-card-list">
        <template v-if="teachers.length">
          <article
            v-for="teacher in teachers"
            :key="teacher.auth_id || teacher.id || teacher.name"
            class="teacher-row"
          >
            <div class="avatar">
              <img
                v-if="getTeacherImage(teacher)"
                :src="getTeacherImage(teacher)"
                :alt="''"
                loading="lazy"
              />
              <span v-else>{{ getDisplayName(teacher).charAt(0) }}</span>
            </div>
            <div class="meta">
              <div class="name">{{ getDisplayName(teacher) }}</div>
              <div v-if="teacher.nickname" class="nickname-name">{{ teacher.nickname }}</div>
              <div class="details">
                {{ getTeacherSubject(teacher) || 'Brak przedmiotu'
                }}<span v-if="getTeacherLevel(teacher)"> • {{ getTeacherLevel(teacher) }}</span>
              </div>
            </div>
            <div class="actions">
              <button class="btn btn-secondary btn-sm" type="button" @click="onShow(teacher)">
                <AppIcon name="person" :size="18" />
                Pokaż
              </button>
              <button class="btn btn-secondary btn-sm" type="button" @click="openChat(teacher)">
                <AppIcon name="forum" :size="18" />
                Napisz
              </button>
              <button
                v-if="!props.isTutorAccount"
                class="btn btn-primary btn-sm"
                type="button"
                @click="openTimetable(teacher)"
              >
                <AppIcon name="calendar_add_on" :size="18" />
                Plan
              </button>
              <button
                class="btn btn-ghost btn-sm remove-btn"
                type="button"
                :disabled="deleting === (teacher.auth_id || teacher.id)"
                @click="onRemove(teacher)"
              >
                <span
                  v-if="deleting === (teacher.auth_id || teacher.id)"
                  class="del-spinner"
                  aria-hidden="true"
                ></span>
                <AppIcon v-else name="person_remove" :size="18" />
                <span class="visually-hidden">Usuń {{ getDisplayName(teacher) }}</span>
              </button>
            </div>
          </article>
        </template>

        <div v-else class="empty-state">
          <AppIcon name="bookmark_added" :size="44" />
          <p>
            {{
              props.isTutorAccount
                ? 'Nie masz jeszcze żadnych studentów.'
                : 'Nie masz jeszcze zapisanych nauczycieli.'
            }}
          </p>
          <button class="btn btn-primary btn-sm" type="button" @click="goToSearch">
            <AppIcon name="search" :size="18" />
            Szukaj korepetycji
          </button>
        </div>
      </div>
    </template>

    <template v-else-if="selectedTeacher && !showTimetable">
      <div class="profile-header">
        <button class="back-button" type="button" @click="selectedTeacher = null">
          <AppIcon name="arrow_back" :size="20" />
          Wróć
        </button>
      </div>

      <div class="profile-content">
        <div class="profile-image">
          <img
            v-if="getTeacherImage(selectedTeacher)"
            :src="getTeacherImage(selectedTeacher)"
            alt=""
          />
          <div v-else class="image-placeholder">
            {{ getDisplayName(selectedTeacher).charAt(0) }}
          </div>
        </div>

        <div class="profile-info">
          <h2 class="profile-name">{{ getDisplayName(selectedTeacher) }}</h2>
          <p class="profile-meta">
            {{ getTeacherSubject(selectedTeacher) }}
            <span v-if="getTeacherLevel(selectedTeacher)"
              >• {{ getTeacherLevel(selectedTeacher) }}</span
            >
          </p>

          <div class="bio-section">
            <p class="profile-bio">{{ selectedTeacher.bio || 'Brak opisu.' }}</p>
          </div>

          <div v-if="selectedTeacher.tags?.length" class="tags-section">
            <div class="tags-label">Specjalizacje:</div>
            <div class="tags-grid">
              <span v-for="tag in selectedTeacher.tags" :key="tag" class="tag">{{ tag }}</span>
            </div>
          </div>

          <button
            class="btn btn-danger"
            type="button"
            :disabled="deleting === (selectedTeacher.auth_id || selectedTeacher.id)"
            @click="onRemove(selectedTeacher)"
          >
            <span
              v-if="deleting === (selectedTeacher.auth_id || selectedTeacher.id)"
              class="del-spinner"
              aria-hidden="true"
            ></span>
            <AppIcon v-else name="person_remove" :size="20" />
            Usuń z listy
          </button>
        </div>
      </div>
    </template>

    <template v-else-if="selectedTeacher && showTimetable">
      <div class="profile-header">
        <button class="back-button" type="button" @click="closeTimetable">
          <AppIcon name="arrow_back" :size="20" />
          Wróć
        </button>
      </div>

      <div class="plan-layout">
        <aside class="plan-sidebar">
          <div class="plan-avatar">
            <img
              v-if="getTeacherImage(selectedTeacher)"
              :src="getTeacherImage(selectedTeacher)"
              alt=""
            />
            <span v-else>{{ getDisplayName(selectedTeacher).charAt(0) }}</span>
          </div>
          <h2 class="plan-name">{{ getDisplayName(selectedTeacher) }}</h2>
          <p class="plan-meta">
            {{ getTeacherSubject(selectedTeacher) }}
            <span v-if="getTeacherLevel(selectedTeacher)"
              >• {{ getTeacherLevel(selectedTeacher) }}</span
            >
          </p>

          <button
            class="btn btn-primary plan-action-button"
            type="button"
            :disabled="submitting"
            @click="submitLessonRequest"
          >
            <AppIcon v-if="submitting" name="progress_activity" :size="20" class="spin" />
            <AppIcon v-else name="event_available" :size="20" />
            {{ submitting ? 'Wysyłanie…' : 'Umów lekcję' }}
          </button>
          <p
            v-if="feedbackMessage"
            class="plan-feedback"
            :class="{ success: !feedbackIsError }"
            role="status"
            aria-live="polite"
          >
            {{ feedbackMessage }}
          </p>
        </aside>

        <div class="plan-main">
          <h3 class="plan-section-title">Plan zajęć</h3>

          <div class="plan-legend" aria-hidden="true">
            <span class="legend-item"><span class="legend-dot available-dot"></span> Dostępne</span>
            <span class="legend-item"><span class="legend-dot selected-dot"></span> Wybrane</span>
            <span class="legend-item"
              ><span class="legend-dot requested-dot"></span> Zarezerwowane</span
            >
            <span class="legend-item"><span class="legend-dot busy-dot"></span> Zajęte</span>
          </div>

          <LoadingBox v-if="timetableLoading" label="Ładowanie planu zajęć" />
          <p v-if="timetableError" class="timetable-error" role="alert">
            {{ timetableError }}
          </p>
          <div v-if="!timetableLoading && !timetableData" class="empty-state">
            <AppIcon name="event_busy" :size="40" />
            <p>Ten korepetytor nie udostępnił jeszcze planu zajęć.</p>
          </div>
          <div v-else-if="!timetableLoading" class="tt-grid-wrap">
            <div class="tt-grid" role="grid" aria-label="Tygodniowy plan zajęć korepetytora">
              <div class="tt-corner" aria-hidden="true"></div>
              <div v-for="d in dayAbbr" :key="d" class="tt-day-header" role="columnheader">
                {{ d }}
              </div>
              <template v-for="hour in gridHours" :key="hour">
                <div class="tt-time-label" role="rowheader">
                  {{ String(hour).padStart(2, '0') }}:00
                </div>
                <div
                  v-for="d in dayKeys"
                  :key="`${d}-${hour}`"
                  class="tt-cell"
                  :class="{
                    available: hasSlot(d, hour) && !isRequested(d, hour) && !isBusy(d, hour),
                    selected: isSelected(d, hour),
                    requested: isRequested(d, hour) && !isBusy(d, hour),
                    busy: isBusy(d, hour),
                  }"
                  role="button"
                  :tabindex="cellDisabled(d, hour) ? -1 : 0"
                  :aria-disabled="cellDisabled(d, hour)"
                  :aria-pressed="isSelected(d, hour)"
                  :aria-label="cellLabel(d, hour)"
                  @click="toggleSlot(d, hour)"
                  @keydown="onCellKeydown($event, d, hour)"
                ></div>
              </template>
            </div>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.teacher-panel {
  width: 100%;
  max-width: 1100px;
  background: var(--surface-strong);
  border-radius: var(--radius);
  padding: 0;
  box-shadow: var(--shadow-soft);
  border: 1px solid var(--border);
  min-height: 0;
  max-height: calc(100vh - 180px);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  margin: 0 auto;
}

.teacher-panel.plan-full {
  max-height: none;
  overflow: visible;
}

.auth-required-card {
  width: min(100%, 520px);
  padding: 28px;
  border-radius: var(--radius);
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
  text-align: center;
  margin: 24px auto;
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
  font-size: 1.25rem;
}

.auth-required-card p {
  margin: 0 0 10px;
  color: var(--text-muted);
  line-height: 1.6;
  font-size: 0.95rem;
}

.auth-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}

.teacher-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px;
  border-bottom: 1px solid var(--border);
}

.teacher-header h2 {
  margin: 0;
  font-size: 1.25rem;
  color: var(--text);
}

.teacher-card-list {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
}

.teacher-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  margin-bottom: 8px;
}

.avatar {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-contrast);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  overflow: hidden;
  flex-shrink: 0;
}

.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.meta {
  min-width: 0;
}

.meta .name {
  font-weight: 700;
  color: var(--text);
  font-size: 1rem;
}

.meta .nickname-name {
  font-weight: 400;
  color: var(--text-muted);
  font-size: 0.8rem;
}

.meta .details {
  font-size: 0.82rem;
  color: var(--text-muted);
  margin-top: 4px;
}

.actions {
  margin-left: auto;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.actions .btn {
  min-height: 40px;
  padding: 7px 10px;
}

.remove-btn {
  color: var(--danger);
}

.profile-header {
  padding: 12px 18px;
  border-bottom: 1px solid var(--border);
}

.back-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  background: transparent;
  border: none;
  color: var(--accent-strong);
  font-weight: 600;
  font-size: 0.9rem;
  cursor: pointer;
  padding: 6px 0;
}

.profile-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  padding: 24px 32px;
  overflow-y: auto;
  flex: 1;
}

.profile-image,
.plan-avatar {
  width: 120px;
  height: 120px;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: var(--accent-contrast);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 42px;
  overflow: hidden;
  flex-shrink: 0;
}

.profile-image img,
.plan-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.image-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.profile-info {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: 100%;
  max-width: 440px;
}

.profile-name {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text);
  text-align: center;
}

.profile-meta,
.plan-meta {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.9rem;
  font-weight: 500;
}

.bio-section,
.tags-section {
  background: var(--surface-muted);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 16px;
  width: 100%;
}

.profile-bio {
  margin: 0;
  line-height: 1.6;
  color: var(--text);
  font-size: 0.9rem;
}

.tags-label {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 8px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.tags-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tag {
  background: var(--accent-soft);
  color: var(--text);
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--border);
}

.plan-layout {
  display: grid;
  grid-template-columns: minmax(200px, 240px) minmax(0, 1fr);
  gap: 24px;
  padding: 24px 32px;
}

.plan-sidebar {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}

.plan-name {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text);
  overflow-wrap: anywhere;
}

.plan-action-button {
  width: 100%;
  margin-top: 6px;
}

.plan-feedback {
  margin: 8px 0 0;
  padding: 8px 12px;
  border-radius: var(--radius-xs);
  font-size: 0.85rem;
  font-weight: 600;
  background: var(--danger-soft);
  color: var(--danger);
  width: 100%;
}

.plan-feedback.success {
  background: var(--success-soft);
  color: var(--success);
}

.plan-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.plan-section-title {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--text);
}

.plan-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 0.8rem;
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

.available-dot {
  background: var(--accent);
}
.selected-dot {
  background: var(--success);
}
.requested-dot {
  background: var(--warning);
}
.busy-dot {
  background: var(--danger);
}

.tt-grid-wrap {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: var(--radius-xs);
  overflow: auto;
  background: var(--surface-strong);
  max-height: 60vh;
}

.tt-grid {
  display: grid;
  grid-template-columns: 46px repeat(7, minmax(34px, 1fr));
  grid-template-rows: 26px repeat(24, 26px);
  gap: 2px;
  padding: 4px;
  background: var(--surface-muted);
  min-width: 420px;
}

.tt-day-header {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  color: var(--text);
  text-transform: uppercase;
  background: var(--surface-strong);
  border-radius: 3px;
  padding: 2px;
}

.tt-time-label {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 600;
  color: var(--text-muted);
  border-radius: 3px;
}

.tt-cell {
  border-radius: 3px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  min-width: 0;
  min-height: 0;
  transition: background var(--motion-fast) ease;
}

.tt-cell:focus-visible {
  outline: 2px solid var(--accent-strong);
  outline-offset: 1px;
  box-shadow: var(--focus-ring);
}

.tt-cell.available {
  background: var(--accent);
  border-color: var(--accent);
  cursor: pointer;
}

.tt-cell.selected {
  background: var(--success);
  border-color: var(--success);
  cursor: pointer;
}

.tt-cell.requested {
  background: var(--warning);
  border-color: var(--warning);
  cursor: not-allowed;
  opacity: 0.75;
}

.tt-cell.busy {
  background: var(--danger);
  border-color: var(--danger);
  cursor: not-allowed;
  opacity: 0.75;
}

.timetable-error {
  color: var(--danger);
  font-weight: 600;
  text-align: center;
}

.del-spinner {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-top-color: transparent;
  border-radius: 50%;
  animation: delSpin 0.6s linear infinite;
}

.spin {
  animation: delSpin 0.9s linear infinite;
}

@keyframes delSpin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 900px) {
  .teacher-row {
    flex-wrap: wrap;
  }

  .actions {
    width: 100%;
    margin-left: 0;
    justify-content: flex-start;
  }

  .plan-layout {
    grid-template-columns: 1fr;
    padding: 18px;
  }

  .profile-content {
    padding: 20px 18px;
  }

  .plan-avatar {
    width: 88px;
    height: 88px;
    font-size: 32px;
  }

  .tt-grid {
    grid-template-rows: 26px repeat(24, 24px);
  }
}
</style>
