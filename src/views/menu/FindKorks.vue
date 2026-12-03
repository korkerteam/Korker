<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase.js'
import { useAuth } from '@/composables/useAuth.js'
import { getBlockedIds, getBlockingMeIds } from '@/services/blockService.js'
import { getAverageRating } from '@/services/ratingService.js'
import { useCityCache } from '@/composables/useCityCache.js'
import CityMap from '@/components/CityMap.vue'
import LoadingBox from '@/components/LoadingBox.vue'
import AppIcon from '@/components/AppIcon.vue'

const props = defineProps({
  filters: {
    type: Object,
    default: () => ({ subjects: [], levels: [], tags: [], lessonPlaces: [], city: '' }),
  },
  likedTeachers: {
    type: Array,
    default: () => [],
  },
  isTutorAccount: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close', 'like-teacher', 'update:selected-filters'])
const router = useRouter()
const { isAuthenticated, openAuthModal } = useAuth()
const tutors = ref([])
const loading = ref(true)
const loadError = ref('')
const decisions = ref({})
const currentIndex = ref(0)
const blockedIds = ref(new Set())
const selectedSubjects = ref([])
const selectedLevels = ref([])
const selectedTags = ref([])
const selectedCity = ref('')
const citySearchInput = ref('')
const cityFilterQuery = ref('')
let cityFilterTimer = null
watch(citySearchInput, (val) => {
  clearTimeout(cityFilterTimer)
  cityFilterTimer = setTimeout(() => {
    cityFilterQuery.value = val
  }, 300)
})
const selectedLessonPlaces = ref([])
const { cities, loadCities } = useCityCache()

const selectedCityInfo = ref(null)

function onCitySelect(city) {
  selectedCityInfo.value = city
  selectedCity.value = city.Name
  emitFilterState()
}
const swipeStartX = ref(null)
const swipeStartY = ref(null)
const swipeOffsetX = ref(0)
const swipeRotation = ref(0)
const cardRef = ref(null)
const showSwipeOverlay = ref(false)
const swipeHintState = ref('neutral')
const teacherRatings = ref({})

const weekdayLabels = [
  'Poniedziałek',
  'Wtorek',
  'Środa',
  'Czwartek',
  'Piątek',
  'Sobota',
  'Niedziela',
]
const dayAbbr = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd']
const gridHours = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]

const subjectOptions = [
  'Język polski',
  'Język angielski',
  'Język niemiecki',
  'Matematyka',
  'Fizyka',
  'Chemia',
  'Biologia',
  'Historia',
  'Geografia',
  'Informatyka',
]
const levelOptions = ['Szkoła podstawowa', 'Liceum', 'Studia']
const tagOptions = ['Matura', 'Egzamin', 'Olimpiada']
const lessonPlaceOptions = ['Online', 'Stacjonarnie', 'Z dojazdem']

function hasSlot(availability, day, hour) {
  const slot = `${String(hour).padStart(2, '0')}:00-${String((hour + 1) % 24).padStart(2, '0')}:00`
  return (availability?.[day] || []).includes(slot)
}

function normalizeChoice(value) {
  if (value == null) return ''
  const text = `${value}`.trim().toLowerCase().replace(/\s+/g, ' ')
  if (['na miejscu', 'stacjonarnie'].includes(text)) return 'stacjonarnie'
  return text
}

function normalizeChoiceList(values = []) {
  return (Array.isArray(values) ? values : [values]).map(normalizeChoice).filter(Boolean)
}

function getTutorTags(tutorPost = {}) {
  const candidates = [
    Array.isArray(tutorPost?.teachingFormats) ? tutorPost.teachingFormats : [],
    tutorPost?.teachingFormat ? [tutorPost.teachingFormat] : [],
    Array.isArray(tutorPost?.tags) ? tutorPost.tags : [],
    tutorPost?.tag ? [tutorPost.tag] : [],
  ]

  return candidates.flat().filter(Boolean).sort()
}

function emitFilterState() {
  emit('update:selected-filters', {
    subjects: [...selectedSubjects.value],
    levels: [...selectedLevels.value],
    tags: [...selectedTags.value],
    lessonPlaces: [...selectedLessonPlaces.value],
    city: selectedCity.value,
  })
}

function getTutorKey(tutor) {
  if (!tutor) return null
  const authId = tutor.auth_id || tutor.authId || tutor.user_id
  if (authId) return String(authId)
  if (tutor.id != null) return String(tutor.id)
  if (tutor.name) return `name:${tutor.name}`
  return null
}

function getDecisionKey(tutor) {
  const baseKey = getTutorKey(tutor)
  if (!baseKey) return null
  return `${baseKey}::${tutor.offerIdx ?? 0}`
}

async function loadTutors() {
  if (!isAuthenticated.value) {
    loading.value = false
    return
  }

  loading.value = true
  loadError.value = ''
  try {
    const [blocked, blocking] = await Promise.all([getBlockedIds(), getBlockingMeIds()])
    blockedIds.value = new Set([...blocked, ...blocking])

    const { data: rows, error } = await supabase
      .from('users')
      .select('id, auth_id, nickname, name, surname, profile_picture, tutor_post')
      .eq('account_type', 'tutor')
      .not('tutor_post', 'is', null)
      .limit(400)

    if (error) throw error

    tutors.value = (rows || [])
      .filter((row) => row.tutor_post && !blockedIds.value.has(row.auth_id))
      .flatMap((row) => {
        const raw = row.tutor_post || {}
        const offers = Array.isArray(raw) ? raw : [raw]
        const renderedName =
          [row.name, row.surname].filter(Boolean).join(' ') || row.nickname || 'Korepetytor'
        return offers.map((tp, offerIndex) => ({
          id: row.id,
          auth_id: row.auth_id,
          nickname: row.nickname || null,
          offerIdx: offerIndex,
          name: renderedName,
          subject: tp.subject || '',
          level: tp.level || '',
          tags: getTutorTags(tp),
          image: tp.photo || row.profile_picture || null,
          bio: tp.description || '',
          price: typeof tp.price === 'number' && tp.price > 0 ? tp.price : null,
          city: tp.city || '',
          lessonPlace: tp.lessonPlace || tp.lesson_place || '',
          teachingFormats: Array.isArray(tp.teachingFormats)
            ? [...tp.teachingFormats].sort()
            : tp.teachingFormat
              ? [tp.teachingFormat]
              : [],
          weeklyAvailability: tp.weeklyAvailability || {},
        }))
      })
  } catch (error) {
    console.error('Failed to load tutors:', error)
    loadError.value = 'Nie udało się wczytać korepetytorów.'
    tutors.value = []
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadTutors()
  loadCities()
  if (typeof window !== 'undefined') {
    window.addEventListener('korker-rating-changed', onRatingChanged)
  }
})

function onRatingChanged(e) {
  const tutorId = e?.detail?.tutorAuthId
  if (!tutorId) return
  getAverageRating(tutorId)
    .then((summary) => {
      teacherRatings.value = { ...teacherRatings.value, [tutorId]: summary }
    })
    .catch(() => {})
}

watch(isAuthenticated, (authenticated) => {
  if (authenticated) {
    loadTutors()
  } else {
    tutors.value = []
    loading.value = false
  }
})

onUnmounted(() => {
  clearTimeout(cityFilterTimer)
  if (typeof window !== 'undefined') {
    window.removeEventListener('korker-rating-changed', onRatingChanged)
  }
})

function matchesTutorFilters(tutor) {
  const activeSubjects = [
    ...(Array.isArray(props.filters?.subjects) ? props.filters.subjects : []),
    ...selectedSubjects.value,
  ]
  const activeLevels = [
    ...(Array.isArray(props.filters?.levels) ? props.filters.levels : []),
    ...selectedLevels.value,
  ]
  const activeTags = [
    ...(Array.isArray(props.filters?.tags) ? props.filters.tags : []),
    ...selectedTags.value,
  ]
  const activeLessonPlaces = [
    ...(Array.isArray(props.filters?.lessonPlaces) ? props.filters.lessonPlaces : []),
    ...selectedLessonPlaces.value,
  ]

  const normalizedSubjects = normalizeChoiceList(activeSubjects)
  const normalizedLevels = normalizeChoiceList(activeLevels)
  const normalizedTags = normalizeChoiceList(activeTags)
  const normalizedLessonPlaces = normalizeChoiceList(activeLessonPlaces)

  const matchesSubject =
    normalizedSubjects.length === 0 ||
    normalizedSubjects.some(
      (subject) => normalizeChoice(tutor.subject) === normalizeChoice(subject),
    )
  const matchesLevel =
    normalizedLevels.length === 0 ||
    normalizedLevels.some((level) => normalizeChoice(tutor.level) === normalizeChoice(level))
  const matchesTags =
    normalizedTags.length === 0 ||
    normalizedTags.some((tag) => normalizeChoiceList(tutor.tags).includes(tag))
  const normalizedTutorLessonPlaces = normalizeChoiceList([
    tutor.lessonPlace || tutor.lesson_place || '',
    ...(Array.isArray(tutor.teachingFormats) ? tutor.teachingFormats : []),
  ])
  const matchesLessonPlaces =
    normalizedLessonPlaces.length === 0 ||
    normalizedLessonPlaces.some((place) => normalizedTutorLessonPlaces.includes(place))
  const cityQuery = `${selectedCity.value || props.filters?.city || ''}`.trim().toLowerCase()
  const matchesCity = !cityQuery || (tutor.city || '').toLowerCase().includes(cityQuery)

  return matchesSubject && matchesLevel && matchesTags && matchesLessonPlaces && matchesCity
}

const filteredTutorsByFilter = computed(() => tutors.value.filter(matchesTutorFilters))

const filteredTutors = computed(() => {
  return filteredTutorsByFilter.value.filter((tutor) => {
    const tutorKey = getDecisionKey(tutor)
    if (!props.isTutorAccount && tutorKey && decisions.value[tutorKey]) {
      return false
    }
    return true
  })
})

const skippedTutorsExist = computed(() => {
  return filteredTutorsByFilter.value.some((tutor) => {
    const tutorKey = getDecisionKey(tutor)
    return tutorKey && decisions.value[tutorKey] === 'bad'
  })
})

const allDecided = computed(() => {
  return filteredTutorsByFilter.value.length > 0 && filteredTutors.value.length === 0
})

const currentTutor = computed(() => {
  const list = filteredTutors.value
  if (!list.length) return null
  const safeIndex = Math.min(Math.max(currentIndex.value, 0), list.length - 1)
  return list[safeIndex] || null
})

const currentTutorRating = computed(() => {
  const tutor = currentTutor.value
  if (!tutor || !tutor.auth_id) return { average: 0, count: 0 }
  return teacherRatings.value[tutor.auth_id] || { average: 0, count: 0 }
})

function getStarFill(rating, index) {
  const diff = Number(rating || 0) - (index - 1)
  if (diff >= 1) return 'filled'
  if (diff >= 0.5) return 'half'
  return ''
}

function loadTutorRating(tutorAuthId) {
  if (!tutorAuthId || teacherRatings.value[tutorAuthId]) return
  getAverageRating(tutorAuthId)
    .then((summary) => {
      teacherRatings.value = {
        ...teacherRatings.value,
        [tutorAuthId]: summary || { average: 0, count: 0 },
      }
    })
    .catch(() => {
      teacherRatings.value = {
        ...teacherRatings.value,
        [tutorAuthId]: { average: 0, count: 0 },
      }
    })
}

watch(
  currentTutor,
  (tutor) => {
    if (tutor?.auth_id) loadTutorRating(tutor.auth_id)
  },
  { immediate: true },
)

watch(
  () => props.filters,
  () => {
    currentIndex.value = 0
    resetSwipe()
  },
  { deep: true },
)

watch(
  () => props.likedTeachers,
  (teachers = []) => {
    const nextDecisions = { ...decisions.value }
    const likedKeys = new Set(teachers.map((teacher) => getTutorKey(teacher)).filter(Boolean))
    filteredTutorsByFilter.value.forEach((tutor) => {
      if (likedKeys.has(getTutorKey(tutor))) {
        const tutorKey = getDecisionKey(tutor)
        if (tutorKey) nextDecisions[tutorKey] = 'good'
      }
    })
    decisions.value = nextDecisions

    const length = filteredTutors.value.length
    if (length === 0) {
      currentIndex.value = 0
      return
    }

    if (currentIndex.value >= length) {
      currentIndex.value = length - 1
    }
  },
  { deep: true, immediate: true },
)

function resetSwipe() {
  swipeStartX.value = null
  swipeStartY.value = null
  swipeOffsetX.value = 0
  swipeRotation.value = 0
  showSwipeOverlay.value = false
  swipeHintState.value = 'neutral'
}

function applyCityFilter() {
  selectedCity.value = citySearchInput.value.trim()
  emitFilterState()
}

function clearFilters() {
  selectedSubjects.value = []
  selectedLevels.value = []
  selectedTags.value = []
  selectedLessonPlaces.value = []
  selectedCity.value = ''
  citySearchInput.value = ''
  currentIndex.value = 0
  resetSwipe()
  emitFilterState()
}

function getSwipeClientX(event) {
  if (event?.touches?.length) return event.touches[0].clientX
  if (event?.changedTouches?.length) return event.changedTouches[0].clientX
  return event?.clientX ?? 0
}

function startSwipe(event) {
  if (event?.target?.closest('button')) {
    swipeStartX.value = null
    return
  }

  swipeStartX.value = getSwipeClientX(event)
  swipeStartY.value = getSwipeClientY(event)
  swipeOffsetX.value = 0
  swipeRotation.value = 0
  showSwipeOverlay.value = false
  swipeHintState.value = 'neutral'

  if (cardRef.value && event.pointerId !== undefined) {
    cardRef.value.setPointerCapture(event.pointerId)
  }
}

function getSwipeClientY(event) {
  if (event?.touches?.length) return event.touches[0].clientY
  if (event?.changedTouches?.length) return event.changedTouches[0].clientY
  return event?.clientY ?? 0
}

function moveSwipe(event) {
  if (swipeStartX.value === null) return

  const currentX = getSwipeClientX(event)
  const currentY = getSwipeClientY(event)
  const delta = currentX - swipeStartX.value
  const verticalDelta = Math.abs(currentY - (swipeStartY.value ?? currentY))

  // Let vertical gestures scroll the page; only capture horizontal swipes.
  if (verticalDelta > Math.abs(delta) && verticalDelta > 8) {
    resetSwipe()
    return
  }

  swipeOffsetX.value = Math.max(-140, Math.min(140, delta))
  swipeRotation.value = Math.max(-18, Math.min(18, delta / 8))

  if (props.isTutorAccount) {
    showSwipeOverlay.value = false
    swipeHintState.value = 'neutral'
  } else if (delta > 110) {
    showSwipeOverlay.value = true
    swipeHintState.value = 'like'
  } else if (delta < -110) {
    showSwipeOverlay.value = true
    swipeHintState.value = 'dislike'
  } else {
    showSwipeOverlay.value = false
    swipeHintState.value = 'neutral'
  }

  if (Math.abs(delta) > 10 && event.cancelable) event.preventDefault()
}

function endSwipe(event) {
  if (swipeStartX.value === null) return

  if (cardRef.value && event.pointerId !== undefined) {
    cardRef.value.releasePointerCapture(event.pointerId)
  }

  const currentX = getSwipeClientX(event)
  const delta = currentX - swipeStartX.value

  if (props.isTutorAccount) {
    if (delta < -80 || delta > 80) {
      nextTutor()
    } else {
      resetSwipe()
    }
    return
  }

  if (delta > 80) {
    handleDecision(true)
  } else if (delta < -80) {
    handleDecision(false)
  } else {
    resetSwipe()
  }
}

function likeTutor() {
  addCurrentTutorToList()
}

function dislikeTutor() {
  const tutor = currentTutor.value
  if (!tutor) return

  const tutorKey = getDecisionKey(tutor)
  if (tutorKey) decisions.value[tutorKey] = 'bad'
  nextTutor()
}

function addCurrentTutorToList() {
  const tutor = currentTutor.value
  if (!tutor) return

  const likedTutor = { ...tutor, id: String(tutor.id) }
  const tutorKey = getDecisionKey(likedTutor)
  if (tutorKey) decisions.value[tutorKey] = 'good'

  emit('like-teacher', likedTutor)
  nextTutor()
}

function handleDecision(isLiked) {
  if (isLiked) {
    likeTutor()
  } else {
    dislikeTutor()
  }
}

function nextTutor() {
  resetSwipe()
  const remaining = filteredTutors.value.length
  if (remaining === 0) {
    currentIndex.value = 0
    return
  }

  const nextIndex = currentIndex.value + 1
  if (nextIndex >= remaining) {
    currentIndex.value = props.isTutorAccount ? remaining - 1 : 0
    return
  }
  currentIndex.value = nextIndex
}

function toggleSelection(category, value) {
  const targetArray =
    category === 'subjects'
      ? selectedSubjects.value
      : category === 'levels'
        ? selectedLevels.value
        : category === 'lessonPlace'
          ? selectedLessonPlaces.value
          : selectedTags.value

  const index = targetArray.indexOf(value)
  if (index > -1) {
    targetArray.splice(index, 1)
  } else {
    targetArray.push(value)
  }

  currentIndex.value = 0
  resetSwipe()
  emitFilterState()
}

function restoreSkippedTutors() {
  const nextDecisions = { ...decisions.value }
  filteredTutorsByFilter.value.forEach((tutor) => {
    const tutorKey = getDecisionKey(tutor)
    if (tutorKey && nextDecisions[tutorKey] === 'bad') {
      delete nextDecisions[tutorKey]
    }
  })
  decisions.value = nextDecisions
  currentIndex.value = 0
  resetSwipe()
}

function goToMyTeachers() {
  router.push({ path: '/', query: { panel: 'teachers' } })
}
</script>

<template>
  <div class="find-korks-panel" :class="{ 'guest-state': !isAuthenticated }">
    <LoadingBox v-if="loading" label="Ładowanie korepetytorów" min-height="560px" />
    <div v-else-if="loadError" class="empty-state-card inline-empty-state">
      <AppIcon name="refresh" :size="44" />
      <h3>Nie udało się wczytać danych</h3>
      <p>{{ loadError }}</p>
      <button class="btn btn-primary" type="button" @click="loadTutors">Spróbuj ponownie</button>
    </div>
    <div
      v-else
      class="tutors-content"
      :class="{ 'empty-results-layout': isAuthenticated && !filteredTutors.length }"
    >
      <div class="tt-col">
        <div v-if="filteredTutors.length && currentTutor" class="tt-section">
          <div class="tt-section-header">Plan lekcji</div>
          <div class="tt-grid-wrap">
            <div class="tt-grid">
              <div class="tt-corner"></div>
              <div v-for="d in dayAbbr" :key="d" class="tt-day-h">{{ d }}</div>
              <template v-for="hour in gridHours" :key="hour">
                <div class="tt-time-l">{{ String(hour).padStart(2, '0') }}:00</div>
                <div
                  v-for="day in weekdayLabels"
                  :key="`${day}-${hour}`"
                  class="tt-c"
                  :class="{ on: hasSlot(currentTutor?.weeklyAvailability, day, hour) }"
                ></div>
              </template>
            </div>
          </div>
        </div>

        <div
          v-if="currentTutor && (currentTutor.bio || currentTutor.lessonDescription)"
          class="bio-box"
        >
          <p>{{ currentTutor.bio || currentTutor.lessonDescription }}</p>
        </div>
      </div>

      <div class="tutor-section">
        <div v-if="!isAuthenticated" class="auth-required-card">
          <AppIcon name="search" :size="44" />
          <h3>Aby szukać nauczycieli</h3>
          <p>
            Zarejestruj konto lub zaloguj się, żeby przeglądać korepetytorów i dodawać ich do swojej
            listy.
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

        <div
          v-else-if="filteredTutors.length && currentTutor"
          ref="cardRef"
          class="tutor-card"
          @pointerdown="startSwipe"
          @pointermove="moveSwipe"
          @pointerup="endSwipe"
          @pointercancel="endSwipe"
          @dragstart.prevent
          :style="{
            '--swipe-offset': `${swipeOffsetX}px`,
            '--swipe-rotation': `${swipeRotation}deg`,
          }"
        >
          <div
            class="card-image"
            :class="{
              'swiping-left':
                !props.isTutorAccount && showSwipeOverlay && swipeHintState === 'dislike',
              'swiping-right':
                !props.isTutorAccount && showSwipeOverlay && swipeHintState === 'like',
            }"
          >
            <div
              v-if="showSwipeOverlay && swipeHintState === 'dislike' && !props.isTutorAccount"
              class="swipe-indicator dislike"
            >
              <AppIcon name="close" :size="36" />
            </div>
            <div
              v-else-if="showSwipeOverlay && swipeHintState === 'like' && !props.isTutorAccount"
              class="swipe-indicator like"
            >
              <AppIcon name="favorite" :size="36" />
            </div>
            <div v-if="currentTutor.image" class="swipe-image-wrapper">
              <img
                class="swipe-image"
                :src="currentTutor.image"
                :alt="currentTutor.name"
                draggable="false"
                @dragstart.prevent
              />
            </div>
          </div>

          <div class="card-info">
            <div class="tutor-main-info">
              <div class="tutor-summary-row">
                <div class="tutor-summary-card">
                  <h3 class="tutor-name">{{ currentTutor.name }}</h3>
                  <p class="tutor-meta">
                    {{ currentTutor.subject || currentTutor.lessonSubject || 'Korepetycje' }} •
                    {{ currentTutor.level || currentTutor.lessonLevel || 'Liceum' }}
                  </p>
                  <p v-if="currentTutor.city" class="tutor-meta">{{ currentTutor.city }}</p>
                </div>
                <div class="tutor-summary-card tutor-summary-price">
                  <p class="tutor-price">
                    {{ currentTutor.price ? `${currentTutor.price} zł/h` : 'Brak ceny' }}
                  </p>
                </div>
                <div v-if="currentTutorRating" class="rating-row">
                  <div
                    class="rating-stars"
                    role="img"
                    :aria-label="
                      currentTutorRating.count
                        ? `Ocena ${currentTutorRating.average.toFixed(1)} z 5, ${currentTutorRating.count} ocen`
                        : 'Brak ocen'
                    "
                  >
                    <AppIcon
                      v-for="i in 5"
                      :key="i"
                      :name="
                        getStarFill(currentTutorRating.average, i) === 'filled'
                          ? 'star'
                          : getStarFill(currentTutorRating.average, i) === 'half'
                            ? 'star_half'
                            : 'star'
                      "
                      :size="18"
                      :fill="getStarFill(currentTutorRating.average, i) !== ''"
                      class="star"
                      :class="getStarFill(currentTutorRating.average, i)"
                    />
                  </div>
                  <span class="rating-value">
                    {{
                      currentTutorRating.count
                        ? `${currentTutorRating.average.toFixed(1)} / 5 (${currentTutorRating.count})`
                        : 'Brak ocen'
                    }}
                  </span>
                </div>
              </div>
            </div>

            <div class="tags-list">
              <span v-for="tag in currentTutor.tags" :key="tag" class="tag">{{ tag }}</span>
            </div>
          </div>
        </div>

        <div
          v-else-if="isAuthenticated && !filteredTutors.length"
          class="empty-state-card inline-empty-state"
        >
          <template v-if="allDecided">
            <AppIcon name="done_all" :size="44" />
            <h3>Dotarłeś do końca</h3>
            <p>Przejrzałeś już wszystkich dostępnych korepetytorów.</p>
            <button
              v-if="skippedTutorsExist"
              class="btn btn-secondary clear-filters-btn"
              type="button"
              @click="restoreSkippedTutors"
            >
              <AppIcon name="undo" :size="18" />
              Pokaż ponownie odrzuconych
            </button>
            <button class="btn btn-primary clear-filters-btn" type="button" @click="goToMyTeachers">
              <AppIcon name="group" :size="18" />
              Przejdź do Moich nauczycieli
            </button>
          </template>
          <template v-else>
            <AppIcon name="search_off" :size="44" />
            <h3>Brak nauczycieli</h3>
            <p>Nie ma wyników dla tych filtrów. Zmień kryteria albo wyczyść filtry.</p>
            <button class="btn btn-secondary clear-filters-btn" type="button" @click="clearFilters">
              <AppIcon name="filter_alt_off" :size="18" />
              Wyczyść filtry
            </button>
          </template>
        </div>

        <div
          v-if="filteredTutors.length && currentTutor && !props.isTutorAccount"
          class="actions"
          @pointerdown.stop
          @pointermove.stop
          @pointerup.stop
          @pointercancel.stop
        >
          <button
            id="dislike-button"
            class="btn-dislike"
            type="button"
            aria-label="Nie pasuje"
            @click.stop.prevent="handleDecision(false)"
          >
            <AppIcon name="close" :size="24" />
          </button>
          <button
            id="like-button"
            class="btn-like"
            type="button"
            aria-label="Lubię"
            @click.stop.prevent="handleDecision(true)"
          >
            <AppIcon name="favorite" :size="24" />
          </button>
        </div>
      </div>

      <div v-if="isAuthenticated" class="tags-filter-section">
        <div class="tags-filter-header">
          <h4>Filtry</h4>
          <span class="filter-count" aria-live="polite"
            >{{ filteredTutorsByFilter.length }} ofert</span
          >
          <button
            v-if="
              selectedSubjects.length ||
              selectedLevels.length ||
              selectedTags.length ||
              selectedLessonPlaces.length ||
              selectedCity
            "
            class="filter-clear-btn"
            type="button"
            @click="clearFilters"
          >
            <AppIcon name="filter_alt_off" :size="16" />
            Wyczyść
          </button>
        </div>

        <div class="filter-group">
          <h5>Miasto</h5>
          <div class="filter-options city-select-group">
            <label class="city-select-label">
              <input
                v-model="citySearchInput"
                type="text"
                placeholder="Wyszukaj miasto"
                autocomplete="off"
                autocorrect="off"
              />
              <button
                v-if="citySearchInput"
                class="clear-city-btn"
                type="button"
                aria-label="Wyczyść miasto"
                @click="citySearchInput = ''"
              >
                <AppIcon name="close" :size="16" />
              </button>
            </label>
            <p
              v-if="citySearchInput.trim().length > 0 && citySearchInput.trim().length < 3"
              class="city-hint"
            >
              Wpisz co najmniej 3 znaki
            </p>
            <CityMap :cities="cities" :filter-query="cityFilterQuery" @city-select="onCitySelect" />
            <div v-if="selectedCityInfo" class="city-selected-info">
              Wybrano: {{ selectedCityInfo.Name }}
            </div>
            <button class="city-apply-button" type="button" @click="applyCityFilter">
              Zastosuj
            </button>
          </div>
        </div>

        <div class="filter-group">
          <h5>Przedmioty</h5>
          <div class="filter-options">
            <label v-for="option in subjectOptions" :key="option">
              <input
                type="checkbox"
                :checked="selectedSubjects.includes(option)"
                @change="toggleSelection('subjects', option)"
              />
              {{ option }}
            </label>
          </div>
        </div>

        <div class="filter-group">
          <h5>Poziom</h5>
          <div class="filter-options">
            <label v-for="option in levelOptions" :key="option">
              <input
                type="checkbox"
                :checked="selectedLevels.includes(option)"
                @change="toggleSelection('levels', option)"
              />
              {{ option }}
            </label>
          </div>
        </div>

        <div class="filter-group">
          <h5>Miejsce lekcji</h5>
          <div class="filter-options">
            <label v-for="option in lessonPlaceOptions" :key="option">
              <input
                type="checkbox"
                :checked="selectedLessonPlaces.includes(option)"
                @change="toggleSelection('lessonPlace', option)"
              />
              {{ option }}
            </label>
          </div>
        </div>

        <div class="filter-group">
          <h5>Tagi</h5>
          <div class="filter-options">
            <label v-for="option in tagOptions" :key="option">
              <input
                type="checkbox"
                :checked="selectedTags.includes(option)"
                @change="toggleSelection('tags', option)"
              />
              {{ option }}
            </label>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.find-korks-panel {
  width: 100%;
  max-width: 100%;
  min-height: 560px;
  height: 100%;
  max-height: calc(100vh - 160px);
  display: flex;
  flex-direction: column;
  gap: 0;
  border-radius: 24px;
  overflow: hidden;
  margin: 0;
  padding: 16px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08);
  box-sizing: border-box;
}

.loading-screen {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1 1 auto;
  width: 100%;
  max-width: 100%;
  min-height: 560px;
  height: 100%;
  max-height: calc(100vh - 160px);
  gap: 16px;
  padding: 24px;
  border-radius: 24px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
  box-sizing: border-box;
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 4px solid var(--border);
  border-top-color: var(--primary-color);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.loading-text {
  font-size: 15px;
  font-weight: 500;
  color: var(--muted);
}

.tutors-content {
  flex: 1;
  padding: 0;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  gap: 16px;
  overflow: hidden;
  align-items: center;
  min-height: 0;
  margin: 0;
}

.tutors-content.empty-results-layout {
  grid-template-columns: minmax(0, 1fr) minmax(260px, 360px);
  gap: 20px;
  align-items: start;
}

.tutors-content.empty-results-layout .tutor-section {
  grid-column: 1;
  justify-self: center;
  padding: 20px 0;
}

.tutors-content.empty-results-layout .tags-filter-section {
  grid-column: 2;
  align-self: start;
}

.find-korks-panel.guest-state .tutors-content {
  display: flex;
  justify-content: center;
  align-items: center;
}

.tt-section {
  flex: 1 1 0;
  min-width: 0;
  padding: 20px;
  border-radius: 24px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
  align-self: flex-start;
  position: sticky;
  top: 24px;
  z-index: 9;
}

.bio-box {
  margin-top: 16px;
  padding: 16px 20px;
  border-radius: 24px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
  max-width: 70ch;
  word-wrap: break-word;
  overflow-wrap: anywhere;
}

.bio-box p {
  margin: 0;
  color: var(--text);
  font-size: 14px;
  line-height: 1.6;
}

.tt-section-header {
  font-size: 14px;
  font-weight: 700;
  color: var(--text);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin-bottom: 12px;
}

.tt-grid-wrap {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
  background: var(--surface-strong);
}

.tt-grid {
  display: grid;
  grid-template-columns: 38px repeat(7, 1fr);
  gap: 2px;
  padding: 3px;
  background: var(--surface-soft);
}

.tt-corner {
  background: transparent;
}

.tt-day-h {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 8px;
  font-weight: 700;
  color: var(--text);
  text-transform: uppercase;
  letter-spacing: 0.03em;
  background: var(--surface-strong);
  border-radius: 3px;
  padding: 2px 0;
}

.tt-time-l {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 8px;
  font-weight: 600;
  color: var(--muted);
  border-radius: 3px;
}

.tt-c {
  border-radius: 3px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  min-height: 22px;
}

.tt-c.on {
  background: var(--accent-strong);
  border-color: var(--accent-strong);
}

.tutor-section {
  min-width: 0;
  width: 100%;
  padding: 0 12px 8px 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow: hidden;
  align-items: center;
  justify-content: center;
}

.auth-required-card,
.empty-state-card {
  width: min(100%, 520px);
  padding: 28px;
  border-radius: 24px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
  text-align: center;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;
}

.auth-required-card h3,
.empty-state-card h3 {
  margin: 0;
  color: var(--text);
  font-size: 22px;
}

.auth-required-card p,
.empty-state-card p {
  margin: 0;
  color: var(--muted);
  line-height: 1.6;
  font-size: 15px;
}

.auth-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}

.btn-primary,
.btn-secondary,
.city-apply-button {
  border: none;
  border-radius: 999px;
  padding: 10px 16px;
  font-weight: 700;
  cursor: pointer;
}

.btn-primary {
  background: var(--accent-strong);
  color: white;
}

.btn-secondary {
  background: var(--surface-soft);
  color: var(--text);
  border: 1px solid var(--border);
}

.city-apply-button {
  background: var(--accent);
  color: white;
}

.tutor-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  touch-action: pan-y;
  user-select: none;
  background: transparent;
  width: 100%;
}

.card-image {
  position: relative;
  display: block;
  width: 100%;
  max-width: 360px;
  aspect-ratio: 3 / 4;
  margin: 0 auto;
  border-radius: var(--radius-md);
  overflow: hidden;
  background: var(--surface-muted);
  box-shadow: var(--shadow-soft);
  transform: translateX(var(--swipe-offset, 0px)) rotate(var(--swipe-rotation, 0deg));
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    filter 0.2s ease;
}

.swipe-image-wrapper {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: var(--surface-soft);
}

.swipe-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
  display: block;
}

.swipe-indicator {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2;
  opacity: 0;
  pointer-events: none;
  color: #ffffff;
  background: rgba(15, 23, 42, 0.16);
}

.swipe-indicator .material-symbols-rounded {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 120px;
  height: 120px;
  border-radius: 50%;
  border: 3px solid rgba(255, 255, 255, 0.85);
  background: rgba(15, 23, 42, 0.35);
}

.card-image.swiping-left .swipe-image-wrapper,
.card-image.swiping-right .swipe-image-wrapper {
  opacity: 0.4;
}

.card-image.swiping-left .swipe-indicator.dislike,
.card-image.swiping-right .swipe-indicator.like {
  opacity: 1;
}

.card-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.tutor-summary-row {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) auto auto;
  gap: 10px;
  align-items: center;
  width: 100%;
}

.rating-row {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  min-width: 0;
}

.rating-stars {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}

.rating-stars .star {
  color: var(--border);
}

.rating-stars .star.filled,
.rating-stars .star.half {
  color: var(--star);
}

.rating-row .rating-value {
  color: var(--text);
  font-size: 13px;
  white-space: nowrap;
}

.tutor-summary-card {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 12px;
  background: var(--surface-soft);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
}

.tutor-name {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
}

.tutor-meta {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
  font-weight: 500;
}

.tutor-price {
  margin: 0;
  font-size: 14px;
  color: var(--text);
  font-weight: 700;
}

.tags-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.tag {
  display: inline-block;
  background: var(--accent-soft);
  color: var(--text);
  padding: 3px 8px;
  border-radius: 12px;
  font-size: 10px;
  font-weight: 600;
  border: 1px solid var(--border);
}

.actions {
  display: flex;
  justify-content: center;
  gap: 40px;
  margin-top: 16px;
}

.btn-like,
.btn-dislike {
  width: 64px;
  height: 64px;
  border: 1px solid transparent;
  border-radius: 50%;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: var(--shadow-soft);
  transition:
    transform var(--motion-fast) ease,
    box-shadow var(--motion-fast) ease;
}

.btn-like:hover,
.btn-dislike:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow);
}

.btn-like {
  background: var(--success);
  color: #ffffff;
}

.btn-dislike {
  background: var(--danger);
  color: #ffffff;
}

.tags-filter-section {
  width: 100%;
  min-width: 0;
  padding: 20px 13px;
  overflow-y: auto;
  border-radius: var(--radius);
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
  max-height: 700px;
  height: 100%;
}

.tags-filter-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 2px solid var(--border-soft);
}

.filter-count {
  margin-left: auto;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text-muted);
}

.filter-clear-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  padding: 4px 8px;
  border: none;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--accent-strong);
  font-size: 0.78rem;
  font-weight: 700;
  cursor: pointer;
}

.filter-clear-btn:hover {
  background: var(--surface-hover);
}

.tags-filter-header h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--text);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.filter-group {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 10px;
}

.filter-group h5 {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.3px;
}

.filter-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
}

.filter-options label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 999px;
  cursor: pointer;
  font-size: 13px;
  color: var(--text);
  background: var(--surface-soft);
  border: 1px solid var(--border);
}

.city-select-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: stretch;
  width: 100%;
}

.city-select-label {
  position: relative;
  display: block;
  width: 100%;
}

.city-select-label input {
  width: 100%;
  padding: 12px 40px 12px 14px;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: var(--surface-strong);
  color: var(--text);
  font-size: 14px;
  box-sizing: border-box;
}

.clear-city-btn {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background 0.15s,
    color 0.15s;
}

.clear-city-btn:hover {
  background: rgba(138, 180, 255, 0.16);
  color: var(--text);
}

.city-hint {
  margin: 6px 0;
  font-size: 12px;
  color: var(--text-muted);
  text-align: center;
}

.city-selected-info {
  padding: 6px 10px;
  font-size: 13px;
  color: var(--text);
  background: var(--surface-soft);
  border-radius: 8px;
  text-align: center;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@media (max-width: 768px) {
  .find-korks-panel {
    max-height: 100%;
    padding: 10px;
    border-radius: 16px;
    overflow-y: auto;
  }

  .tutors-content {
    display: grid;
    grid-template-columns: 1fr;
    gap: 12px;
    overflow: visible;
    align-items: start;
  }

  .tt-section,
  .tutor-section,
  .tags-filter-section {
    width: 100%;
    max-width: 100%;
    min-width: 0;
    position: static;
    top: auto;
    padding: 12px;
    border-radius: 16px;
  }

  .tutor-section {
    order: 1;
    padding: 0;
    gap: 10px;
    justify-content: flex-start;
  }

  .tt-col {
    align-self: start;
  }

  .tt-col {
    min-width: 0;
    max-width: 100%;
    align-self: start;
  }

  .tt-section {
    order: 2;
  }

  .tags-filter-section {
    order: 3;
  }

  .auth-required-card,
  .empty-state-card {
    width: 100%;
    padding: 18px;
    border-radius: 18px;
  }

  .card-image {
    width: min(100%, 280px);
    height: auto;
    aspect-ratio: 3 / 4;
    max-height: 56vh;
    margin: 0 auto;
  }

  .tutor-card {
    width: 100%;
    gap: 10px;
  }

  .tutor-summary-row {
    grid-template-columns: 1fr;
  }

  .actions {
    gap: 20px;
    margin-top: 8px;
  }

  .btn-like,
  .btn-dislike {
    width: 64px;
    height: 64px;
    font-size: 22px;
  }

  .filter-group {
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }

  .filter-group h5 {
    min-width: 0;
  }

  .filter-options {
    width: 100%;
  }

  .filter-options label {
    flex: 1 1 calc(50% - 6px);
    justify-content: center;
  }

  .city-select-group {
    flex-direction: column;
    align-items: stretch;
  }

  .city-apply-button {
    width: 100%;
  }
}
</style>

<style>
.tt-section .tt-grid-wrap {
  width: 100%;
  min-height: 420px;
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
  background: var(--surface-strong);
}

.tt-section .tt-grid {
  display: grid;
  grid-template-columns: 38px repeat(7, 1fr);
  gap: 2px;
  padding: 3px;
  background: var(--surface-soft);
}

.tt-section .tt-corner {
  background: transparent;
}

.tt-section .tt-day-h {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 8px;
  font-weight: 700;
  color: var(--text);
  text-transform: uppercase;
  letter-spacing: 0.03em;
  background: var(--surface-strong);
  border-radius: 3px;
  padding: 2px 0;
}

.tt-section .tt-time-l {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 8px;
  font-weight: 600;
  color: var(--muted);
  border-radius: 3px;
}

.tt-section .tt-c {
  border-radius: 3px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  min-height: 22px;
}

.tt-section .tt-c.on {
  background: var(--accent-strong);
  border-color: var(--accent-strong);
}
</style>
