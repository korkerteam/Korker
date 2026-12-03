<script setup>
import AppIcon from '@/components/AppIcon.vue'

const props = defineProps({
  isTutorAccount: {
    type: Boolean,
    default: false,
  },
  activePanel: {
    type: String,
    default: null,
  },
})

const emit = defineEmits([
  'toggleProfile',
  'toggleRank',
  'toggleTeachers',
  'toggleSearch',
  'toggleCalendar',
])

const items = [
  {
    panel: 'search',
    icon: 'search',
    label: () => (props.isTutorAccount ? 'Zobacz innych nauczycieli' : 'Szukaj korepetycji'),
    event: 'toggleSearch',
  },
  { panel: 'ranks', icon: 'military_tech', label: () => 'Ranking', event: 'toggleRank' },
  {
    panel: 'teachers',
    icon: 'group',
    label: () => (props.isTutorAccount ? 'Moi studenci' : 'Moi nauczyciele'),
    event: 'toggleTeachers',
  },
  { panel: 'calendar', icon: 'calendar_month', label: () => 'Kalendarz', event: 'toggleCalendar' },
]
</script>

<template>
  <nav class="menu-sidebar" aria-label="Menu aplikacji">
    <button
      v-for="item in items"
      :key="item.panel"
      class="menu-item"
      type="button"
      :aria-current="activePanel === item.panel ? 'page' : undefined"
      @click="emit(item.event)"
    >
      <span class="icon">
        <AppIcon :name="item.icon" :size="20" :fill="activePanel === item.panel" />
      </span>
      <span>{{ item.label() }}</span>
    </button>
  </nav>
</template>

<style scoped>
.menu-sidebar {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 24px 0;
  max-height: 78vh;
  overflow: visible;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 64px;
  padding: 12px 18px;
  border: 1px solid transparent;
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 0.92rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  text-align: left;
  cursor: pointer;
  transition:
    transform var(--motion-fast) ease,
    background-color var(--motion-fast) ease,
    box-shadow var(--motion-fast) ease;
}

.menu-item:hover {
  background: var(--primary-hover);
}

.menu-item[aria-current='page'] {
  box-shadow: 0 0 0 3px var(--accent-soft);
  background: var(--primary-hover);
}

.icon {
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.18);
  flex-shrink: 0;
}

:global(:root[data-contrast='high']) .icon {
  background: transparent;
  color: var(--accent-contrast);
}
@media (max-width: 900px) {
  .menu-sidebar {
    display: none;
  }
}
</style>
