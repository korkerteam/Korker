<script setup>
import { computed } from 'vue'
import AppIcon from '@/components/AppIcon.vue'

const props = defineProps({
  unreadCount: {
    type: Number,
    default: 0,
  },
  hidden: {
    type: Boolean,
    default: false,
  },
  expanded: {
    type: Boolean,
    default: false,
  },
})
defineEmits(['toggle'])

const ariaLabel = computed(() => {
  if (props.unreadCount > 0) {
    return `Otwórz czat, ${props.unreadCount} nieprzeczytanych wiadomości`
  }
  return props.expanded ? 'Zamknij czat' : 'Otwórz czat'
})
</script>

<template>
  <button
    v-if="!props.hidden"
    type="button"
    class="fab"
    :aria-label="ariaLabel"
    :aria-expanded="props.expanded"
    title="Czat"
    @click="$emit('toggle')"
  >
    <AppIcon name="forum" :size="24" />
    <span v-if="props.unreadCount > 0" class="fab-badge" aria-hidden="true">
      {{ props.unreadCount > 9 ? '9+' : props.unreadCount }}
    </span>
  </button>
</template>

<style scoped>
.fab {
  position: fixed;
  bottom: 24px;
  right: 24px;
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
  box-shadow: var(--shadow-soft);
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}
.fab:hover {
  transform: scale(1.08);
  box-shadow: var(--shadow);
}
.fab:active {
  transform: scale(0.93);
}
.fab-badge {
  position: absolute;
  top: 8px;
  right: 8px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: var(--radius-pill);
  background: var(--danger);
  color: var(--surface-strong);
  font-size: 0.7rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: var(--shadow-soft);
}
@media (max-width: 768px) {
  .fab {
    width: var(--fab-size-mobile);
    height: var(--fab-size-mobile);
    right: 16px;
    bottom: 16px;
  }
}
</style>
