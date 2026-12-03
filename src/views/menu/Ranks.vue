<script setup>
import { onMounted, ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import LoadingBox from '@/components/LoadingBox.vue'
import AppIcon from '@/components/AppIcon.vue'
import { supabase } from '@/lib/supabase.js'

const router = useRouter()
const loading = ref(true)
const errorMessage = ref('')
const rankingData = ref([])

const TOP_LIMIT = 10

async function loadTutorRatings(authIds) {
  if (!authIds.length) return {}
  const summary = {}

  for (let index = 0; index < authIds.length; index += 200) {
    const chunk = authIds.slice(index, index + 200)
    const { data, error } = await supabase
      .from('ratings')
      .select('tutor_auth_id, rating')
      .in('tutor_auth_id', chunk)

    if (error || !data) continue

    for (const entry of data) {
      const tutorId = entry.tutor_auth_id
      if (!tutorId) continue
      if (!summary[tutorId]) summary[tutorId] = { total: 0, count: 0 }
      const numeric = Number(entry.rating)
      if (!Number.isFinite(numeric)) continue
      summary[tutorId].total += numeric
      summary[tutorId].count += 1
    }
  }

  return Object.fromEntries(
    Object.entries(summary).map(([tutorAuthId, stats]) => [
      tutorAuthId,
      {
        average: stats.count ? stats.total / stats.count : 0,
        count: stats.count,
      },
    ]),
  )
}

async function loadRanks() {
  loading.value = true
  errorMessage.value = ''
  try {
    const { data: rows, error } = await supabase
      .from('users')
      .select('id, auth_id, nickname, name, surname, profile_picture, tutor_post')
      .eq('account_type', 'tutor')
      .not('tutor_post', 'is', null)
      .limit(500)

    if (error) {
      errorMessage.value = 'Nie udało się wczytać rankingu.'
      rankingData.value = []
      return
    }

    const tutors = (rows || [])
      .filter((row) => row.tutor_post)
      .map((row, index) => {
        const raw = row.tutor_post || {}
        const offers = Array.isArray(raw) ? raw : raw ? [raw] : []
        const subjects = Array.from(
          new Set(
            offers.map((offer) => offer.subject || offer.lessonSubject || '').filter(Boolean),
          ),
        )
        const levels = Array.from(
          new Set(offers.map((offer) => offer.level || offer.lessonLevel || '').filter(Boolean)),
        )
        const tutorPost = offers[0] || {}
        const renderedName =
          [row.name, row.surname].filter(Boolean).join(' ') || row.nickname || 'Korepetytor'

        return {
          id: row.id || row.auth_id || `${renderedName}-${index}`,
          auth_id: row.auth_id || null,
          nickname: row.nickname || null,
          name: renderedName,
          subjects,
          levels,
          price: typeof tutorPost.price === 'number' ? tutorPost.price : null,
          city: tutorPost.city || '',
          image: tutorPost.photo || row.profile_picture || null,
          profile_picture: row.profile_picture || null,
          tutor_post: tutorPost || null,
          account_type: 'tutor',
        }
      })

    const authIds = tutors.map((entry) => entry.auth_id).filter(Boolean)
    const ratings = await loadTutorRatings(authIds)

    rankingData.value = tutors
      .map((entry) => ({
        ...entry,
        rating: ratings[entry.auth_id] || { average: 0, count: 0 },
      }))
      .filter((entry) => entry.rating.count > 0)
      .sort((a, b) => {
        if (b.rating.average !== a.rating.average) return b.rating.average - a.rating.average
        return b.rating.count - a.rating.count
      })
      .slice(0, TOP_LIMIT)
  } finally {
    loading.value = false
  }
}

onMounted(loadRanks)

const topLabel = computed(() => `TOP ${Math.min(TOP_LIMIT, rankingData.value.length) || TOP_LIMIT}`)

function rankLabel(index) {
  return `Miejsce ${index + 1} z ${rankingData.value.length}: ${rankingData.value[index]?.name}`
}

function openTeacher(entry) {
  if (!entry) return
  const identifier = entry.nickname || entry.auth_id || entry.id
  if (!identifier) return
  router.push({ name: 'user-profile', params: { nickname: identifier } })
}
</script>

<template>
  <LoadingBox v-if="loading" label="Ładowanie rankingu" />
  <section v-else class="ranks-panel" aria-labelledby="ranks-heading">
    <div class="ranks-header">
      <div class="header-badge">
        <AppIcon name="leaderboard" :size="20" />
        <span>{{ topLabel }}</span>
      </div>
      <div>
        <h3 id="ranks-heading">Top nauczycieli</h3>
        <p>Aktualna klasyfikacja</p>
      </div>
    </div>

    <div class="ranks-body">
      <div v-if="errorMessage" class="state-box">
        <AppIcon name="error" :size="40" />
        <p>{{ errorMessage }}</p>
        <button class="btn btn-secondary btn-sm" type="button" @click="loadRanks">
          <AppIcon name="refresh" :size="18" />
          Spróbuj ponownie
        </button>
      </div>

      <div v-else-if="rankingData.length === 0" class="state-box">
        <AppIcon name="military_tech" :size="44" />
        <p>Ranking jest jeszcze pusty.</p>
        <span>Pojawi się, gdy korepetytorzy zbiorą pierwsze oceny.</span>
      </div>

      <ol v-else class="ranks-list">
        <li
          v-for="(entry, index) in rankingData"
          :key="entry.id || entry.name"
          :class="['rank-row', { featured: index < 3 }]"
          role="button"
          tabindex="0"
          :aria-label="rankLabel(index)"
          @click="openTeacher(entry)"
          @keydown.enter.prevent="openTeacher(entry)"
          @keydown.space.prevent="openTeacher(entry)"
        >
          <div class="rank-pill" :class="`rank-${index + 1}`" aria-hidden="true">
            <AppIcon v-if="index < 3" name="workspace_premium" :size="22" />
            <span v-else class="rank-number">{{ index + 1 }}</span>
          </div>
          <div class="rank-content">
            <span class="name">{{ entry.name }}</span>
            <div class="featured-meta">
              <span class="featured-rating">
                <AppIcon name="star" :size="16" :fill="entry.rating.count > 0" />
                {{ entry.rating.average.toFixed(1) }} / 5
                <span class="rating-count">({{ entry.rating.count }})</span>
              </span>
              <span v-if="entry.city" class="featured-city">
                <AppIcon name="location_on" :size="16" />
                {{ entry.city }}
              </span>
            </div>
          </div>
          <span v-if="entry.subjects.length" class="subject-chip">
            {{ entry.subjects.join(', ') }}
          </span>
        </li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.ranks-panel {
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-soft);
  overflow: hidden;
  min-height: 0;
  max-height: calc(74vh - 50px);
  display: flex;
  flex-direction: column;
}

.ranks-header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 22px;
  background: var(--accent-soft);
  border-bottom: 1px solid var(--border);
}

.header-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
}

.ranks-header h3 {
  margin: 0 0 4px;
  color: var(--text);
  font-size: 20px;
  font-weight: 800;
}

.ranks-header p {
  margin: 0;
  color: var(--text-muted);
  font-size: 13px;
}

.ranks-body {
  padding: 18px 20px 24px;
  overflow-y: auto;
  min-height: 0;
}

.ranks-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rank-row {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  cursor: pointer;
  border-radius: var(--radius-sm);
  background: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
  transition:
    transform var(--motion-fast) ease,
    box-shadow var(--motion-fast) ease,
    background-color var(--motion-fast) ease;
}

.rank-row:hover,
.rank-row:focus-visible {
  transform: translateY(-1px);
  background: var(--surface-hover);
}

.rank-row.featured {
  background: var(--accent-soft);
  border-color: var(--accent);
}

.rank-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-sm);
  color: #ffffff;
  font-weight: 800;
  font-size: 15px;
}

.rank-1 {
  background: #9a6700;
}

.rank-2 {
  background: #55657a;
}

.rank-3 {
  background: #8a5322;
}

.rank-4,
.rank-5,
.rank-6,
.rank-7,
.rank-8,
.rank-9,
.rank-10 {
  background: var(--accent);
}

:global(:root[data-contrast='high']) .rank-pill {
  background: var(--accent);
  color: var(--accent-contrast);
  border: 2px solid currentColor;
}

.rank-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.featured-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
}

.featured-rating,
.featured-city {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.featured-rating .material-symbols-rounded {
  color: var(--star);
}

.rating-count {
  color: var(--text-muted);
  font-weight: 500;
}

.name {
  font-weight: 700;
  color: var(--text);
  letter-spacing: 0.01em;
}

.subject-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 7px 10px;
  border-radius: var(--radius-pill);
  background: var(--accent-soft);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  border: 1px solid var(--border);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 48px 20px;
  text-align: center;
  color: var(--text-muted);
}

.state-box p {
  margin: 0;
  font-weight: 700;
  color: var(--text);
}

.state-box span {
  font-size: 0.9rem;
}

@media (max-width: 640px) {
  .rank-row {
    grid-template-columns: 44px minmax(0, 1fr);
  }

  .subject-chip {
    display: none;
  }

  .ranks-body {
    padding: 14px;
  }
}
</style>
