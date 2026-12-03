<script setup>
import AppIcon from '@/components/AppIcon.vue'

defineProps({
  minHeight: { type: String, default: '240px' },
  label: { type: String, default: 'Ładowanie' },
})
</script>

<template>
  <div
    class="loading-box"
    :style="{ minHeight }"
    role="status"
    aria-live="polite"
    :aria-label="label"
  >
    <AppIcon name="progress_activity" :size="32" class="spinner" />
    <span class="visually-hidden">{{ label }}</span>
  </div>
</template>

<style scoped>
.loading-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  border-radius: var(--radius-sm);
  background: linear-gradient(
    100deg,
    var(--surface-muted) 20%,
    var(--surface-soft) 40%,
    var(--surface-muted) 60%
  );
  background-size: 220% 100%;
  animation: loading-shimmer 1.3s ease-in-out infinite;
  color: var(--accent-strong);
}

.spinner {
  animation: loading-spin 1s linear infinite;
}

@keyframes loading-shimmer {
  0% {
    background-position: 100% 0;
  }
  100% {
    background-position: -100% 0;
  }
}

@keyframes loading-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .loading-box,
  .spinner {
    animation: none;
  }
}
</style>
