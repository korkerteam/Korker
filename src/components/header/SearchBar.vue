<script setup>
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase.js'
import AppIcon from '@/components/AppIcon.vue'

const router = useRouter()

const query = ref('')
const isOpen = ref(false)
const isSearchOpen = ref(false)
const results = ref([])
const loading = ref(false)
const errorMessage = ref('')
const activeIndex = ref(-1)
const desktopSearchInput = ref(null)
const mobileSearchInput = ref(null)
const isDesktop = ref(true)
const formRef = ref(null)
let searchTimeout = null
let abortController = null
let requestId = 0

const MIN_QUERY = 2

function updateViewport() {
  isDesktop.value = window.innerWidth > 768
}

function getDisplayName(record) {
  return (
    record?.nickname ||
    [record?.name, record?.surname].filter(Boolean).join(' ').trim() ||
    'Nieznany'
  )
}

function sanitizePattern(value) {
  // PostgREST treats commas, parentheses and percent/underscore as syntax.
  return value
    .replace(/[,%_()"'\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

async function fetchUsers() {
  const raw = query.value.trim()
  const value = sanitizePattern(raw)

  if (value.length < MIN_QUERY) {
    results.value = []
    isOpen.value = false
    return
  }

  abortController?.abort()
  abortController = new AbortController()
  const currentRequest = ++requestId

  loading.value = true
  errorMessage.value = ''
  isOpen.value = true

  const { data, error } = await supabase
    .from('users')
    .select('auth_id, nickname, name, surname, profile_picture')
    .or(`nickname.ilike.%${value}%,name.ilike.%${value}%,surname.ilike.%${value}%`)
    .limit(6)
    .abortSignal(abortController.signal)

  if (currentRequest !== requestId) return

  loading.value = false

  if (error) {
    if (error.name === 'AbortError') return
    results.value = []
    errorMessage.value = 'Nie udało się wyszukać. Spróbuj ponownie.'
    return
  }

  results.value = data || []
  activeIndex.value = -1
  isOpen.value = true
}

function openResults() {
  if (query.value.trim().length >= MIN_QUERY) {
    isOpen.value = true
  }
}

function handleFocusOut(event) {
  if (!formRef.value?.contains(event.relatedTarget)) {
    isOpen.value = false
    activeIndex.value = -1
  }
}

function clearQuery() {
  query.value = ''
  results.value = []
  errorMessage.value = ''
  isOpen.value = false
  activeIndex.value = -1
  desktopSearchInput.value?.focus()
  mobileSearchInput.value?.focus()
}

function toggleSearch() {
  isSearchOpen.value = !isSearchOpen.value
  if (isSearchOpen.value) {
    nextTick(() => mobileSearchInput.value?.focus())
  } else {
    clearQuery()
  }
}

function closeSearch() {
  isSearchOpen.value = false
  results.value = []
  isOpen.value = false
  activeIndex.value = -1
}

function goToResult(user) {
  const identifier = user.nickname || user.auth_id
  if (!identifier) return
  router.push(`/user/${encodeURIComponent(identifier)}`)
  isOpen.value = false
  activeIndex.value = -1
  if (!isDesktop.value) closeSearch()
}

function onSubmit() {
  if (activeIndex.value >= 0 && results.value[activeIndex.value]) {
    goToResult(results.value[activeIndex.value])
    return
  }

  const value = query.value.trim()
  if (!value) return

  if (results.value[0]) {
    goToResult(results.value[0])
    return
  }

  router.push(`/user/${encodeURIComponent(value)}`)
  closeSearch()
}

function moveActive(delta) {
  if (!results.value.length) return
  isOpen.value = true
  const next = activeIndex.value + delta
  if (next < 0) activeIndex.value = results.value.length - 1
  else if (next >= results.value.length) activeIndex.value = 0
  else activeIndex.value = next
}

function onInputKeydown(event) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveActive(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveActive(-1)
  } else if (event.key === 'Escape') {
    isOpen.value = false
    activeIndex.value = -1
  }
}

watch(query, (value) => {
  clearTimeout(searchTimeout)
  if (sanitizePattern(value).length < MIN_QUERY) {
    results.value = []
    isOpen.value = false
    activeIndex.value = -1
    return
  }

  searchTimeout = window.setTimeout(fetchUsers, 250)
})

onMounted(() => {
  updateViewport()
  window.addEventListener('resize', updateViewport)
})

onBeforeUnmount(() => {
  clearTimeout(searchTimeout)
  abortController?.abort()
  window.removeEventListener('resize', updateViewport)
})
</script>

<template>
  <form
    ref="formRef"
    class="searchbar"
    role="search"
    @submit.prevent="onSubmit"
    @focusout="handleFocusOut"
  >
    <template v-if="isDesktop">
      <label class="search-input">
        <AppIcon name="search" :size="18" class="search-icon" />
        <span class="visually-hidden">Szukaj użytkowników</span>
        <input
          ref="desktopSearchInput"
          v-model="query"
          type="search"
          name="q"
          placeholder="Szukaj"
          role="combobox"
          aria-label="Szukaj użytkowników"
          aria-autocomplete="list"
          :aria-expanded="isOpen"
          aria-controls="desktop-search-results"
          maxlength="100"
          @input="openResults"
          @focus="openResults"
          @keydown="onInputKeydown"
        />
        <button
          v-if="query"
          class="clear-btn"
          type="button"
          aria-label="Wyczyść wyszukiwanie"
          @mousedown.prevent="clearQuery"
        >
          <AppIcon name="close" :size="16" />
        </button>
      </label>

      <div v-if="isOpen" class="search-popup desktop-search">
        <div
          id="desktop-search-results"
          class="results-list"
          role="listbox"
          aria-label="Wyniki wyszukiwania"
        >
          <div v-if="loading" class="result-loading" role="status">Szukanie…</div>
          <div v-else-if="errorMessage" class="result-empty" role="alert">{{ errorMessage }}</div>
          <div v-else-if="results.length === 0" class="result-empty">Brak wyników</div>
          <template v-else>
            <button
              v-for="(user, index) in results"
              :id="`desktop-result-${index}`"
              :key="user.auth_id"
              class="result-item"
              :class="{ active: activeIndex === index }"
              type="button"
              role="option"
              :aria-selected="activeIndex === index"
              @mouseenter="activeIndex = index"
              @mousedown.prevent="goToResult(user)"
            >
              <div class="result-avatar">
                <img
                  v-if="user.profile_picture"
                  :src="user.profile_picture"
                  alt=""
                  class="result-avatar-img"
                />
                <span v-else class="result-avatar-letter">{{
                  (user.nickname || user.name || '?').charAt(0).toUpperCase()
                }}</span>
              </div>
              <div class="result-text">
                <span class="result-title">{{ getDisplayName(user) }}</span>
                <span
                  v-if="user.nickname && (user.name || user.surname)"
                  class="result-description"
                >
                  {{ [user.name, user.surname].filter(Boolean).join(' ') }}
                </span>
              </div>
            </button>
          </template>
        </div>
      </div>
    </template>

    <button
      v-if="!isDesktop"
      class="search-trigger"
      type="button"
      aria-label="Szukaj użytkowników"
      :aria-expanded="isSearchOpen"
      @click="toggleSearch"
    >
      <AppIcon :name="isSearchOpen ? 'close' : 'search'" :size="20" />
    </button>

    <div v-if="!isDesktop && isSearchOpen" class="search-popup" @click.stop>
      <label class="search-input">
        <AppIcon name="search" :size="18" class="search-icon" />
        <span class="visually-hidden">Szukaj użytkowników</span>
        <input
          ref="mobileSearchInput"
          v-model="query"
          type="search"
          name="q"
          placeholder="Szukaj"
          role="combobox"
          aria-label="Szukaj użytkowników"
          aria-autocomplete="list"
          :aria-expanded="isOpen"
          aria-controls="mobile-search-results"
          maxlength="100"
          @input="openResults"
          @focus="openResults"
          @keydown="onInputKeydown"
        />
        <button
          v-if="query"
          class="clear-btn"
          type="button"
          aria-label="Wyczyść wyszukiwanie"
          @mousedown.prevent="clearQuery"
        >
          <AppIcon name="close" :size="16" />
        </button>
      </label>

      <div
        id="mobile-search-results"
        class="results-list"
        role="listbox"
        aria-label="Wyniki wyszukiwania"
      >
        <div v-if="loading" class="result-loading" role="status">Szukanie…</div>
        <div v-else-if="errorMessage" class="result-empty" role="alert">{{ errorMessage }}</div>
        <div v-else-if="results.length === 0" class="result-empty">Brak wyników</div>
        <template v-else>
          <button
            v-for="(user, index) in results"
            :id="`mobile-result-${index}`"
            :key="user.auth_id"
            class="result-item"
            :class="{ active: activeIndex === index }"
            type="button"
            role="option"
            :aria-selected="activeIndex === index"
            @mousedown.prevent="goToResult(user)"
          >
            <div class="result-avatar">
              <img
                v-if="user.profile_picture"
                :src="user.profile_picture"
                alt=""
                class="result-avatar-img"
              />
              <span v-else class="result-avatar-letter">{{
                (user.nickname || user.name || '?').charAt(0).toUpperCase()
              }}</span>
            </div>
            <div class="result-text">
              <span class="result-title">{{ getDisplayName(user) }}</span>
              <span v-if="user.nickname && (user.name || user.surname)" class="result-description">
                {{ [user.name, user.surname].filter(Boolean).join(' ') }}
              </span>
            </div>
          </button>
        </template>
      </div>
    </div>
  </form>
</template>

<style scoped>
.searchbar {
  position: relative;
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  min-width: 0;
  max-width: 100%;
  margin: 0;
  padding: 0;
  z-index: var(--z-search-popup);
}

@media (min-width: 769px) {
  .searchbar {
    flex: 0 1 250px;
    min-width: 190px;
  }
}

.search-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: var(--surface-strong);
  color: var(--accent-strong);
  box-shadow: var(--shadow-soft);
  cursor: pointer;
}

.search-trigger:hover {
  border-color: var(--accent);
}

.search-popup {
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  width: min(340px, calc(100vw - 24px));
  padding: 8px;
  border-radius: var(--radius-sm);
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow);
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: var(--z-search-popup);
}

.search-popup.desktop-search {
  top: calc(100% + 8px);
  left: 0;
  transform: none;
  width: 100%;
  min-width: 250px;
  max-width: 340px;
  padding: 0;
  border: none;
  background: transparent;
  box-shadow: none;
}

.search-input {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  height: 44px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  width: 100%;
  box-sizing: border-box;
  box-shadow: var(--shadow-soft);
  cursor: text;
}

.search-input:focus-within {
  border-color: var(--accent);
  box-shadow: var(--focus-ring);
}

.search-icon {
  color: var(--accent-strong);
}

.search-input input {
  border: none;
  outline: none;
  font-size: 0.9rem;
  padding: 0;
  width: 100%;
  height: 100%;
  background: transparent;
  color: var(--text);
  position: relative;
  min-width: 0;
}

.search-input input:focus-visible {
  outline: none;
  box-shadow: none;
}

.search-input input::-webkit-search-cancel-button,
.search-input input::-webkit-search-decoration {
  -webkit-appearance: none;
  appearance: none;
  display: none;
}

.search-input input::-ms-clear,
.search-input input::-ms-reveal {
  display: none;
  width: 0;
  height: 0;
}

.clear-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  flex-shrink: 0;
}

.clear-btn:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.results-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 300px;
  overflow-y: auto;
  padding: 6px;
  border-radius: var(--radius-sm);
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
}

.result-loading,
.result-empty,
.result-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  border: none;
  border-radius: var(--radius-xs);
  padding: 8px 12px;
  text-align: left;
  background: transparent;
  color: var(--text);
}

.result-loading,
.result-empty {
  color: var(--text-muted);
  font-size: 0.9rem;
  justify-content: center;
}

.result-empty {
  padding: 16px 12px;
  text-align: center;
}

.result-item {
  cursor: pointer;
}

.result-item:hover,
.result-item.active {
  background: var(--surface-hover);
}

.result-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  flex-shrink: 0;
  overflow: hidden;
  background: var(--accent);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--accent-contrast);
  font-weight: 700;
  font-size: 15px;
}

.result-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.result-avatar-letter {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.result-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.result-title {
  font-size: 0.95rem;
  font-weight: 600;
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
}

.result-description {
  font-size: 0.8rem;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 768px) {
  .searchbar {
    width: auto;
    min-width: auto;
    margin: 0;
  }

  .search-trigger {
    width: 40px;
    height: 40px;
  }

  .search-popup {
    width: min(320px, calc(100vw - 20px));
    left: auto;
    right: -46px;
    transform: none;
  }
}
</style>
