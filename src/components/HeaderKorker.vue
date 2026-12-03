<script setup>
import logo from '@/assets/photos/logo.png'
</script>

<template>
  <router-link class="header-button" :to="{ name: 'home' }" aria-label="Korker — strona główna">
    <img class="logo-image" :src="logo" alt="" width="40" height="40" />
    <span class="logo-text">Korker</span>
  </router-link>
</template>

<style scoped>
.header-button {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 12px 22px;
  font-family: Horizon, 'Inter', system-ui, sans-serif;
  font-size: clamp(1.4rem, 2.4vw, 2rem);
  font-weight: 800;
  color: var(--logo-color);
  background: var(--surface-strong);
  border: 1px solid var(--border);
  border-radius: 0 var(--radius) var(--radius) 0;
  box-shadow: var(--shadow-soft);
  text-decoration: none;
  transition:
    transform var(--motion-fast) ease,
    box-shadow var(--motion-fast) ease,
    border-color var(--motion-fast) ease;
}

.header-button:hover {
  transform: translateY(-1px);
  border-color: var(--accent);
}

.logo-image {
  width: 40px;
  height: 40px;
  object-fit: contain;
}

.logo-text {
  display: inline-block;
  letter-spacing: -0.04em;
}

@media (max-width: 768px) {
  .header-button {
    padding: 8px 12px;
    font-size: 1.15rem;
    gap: 8px;
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  }

  .logo-image {
    width: 32px;
    height: 32px;
  }
}
</style>
