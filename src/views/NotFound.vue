<script setup>
import { useRouter } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'

const router = useRouter()
</script>

<template>
  <main class="not-found">
    <AppIcon name="explore_off" :size="56" />
    <h1>Nie znaleziono strony</h1>
    <p>Ten adres nie istnieje albo został przeniesiony.</p>
    <button class="btn btn-primary" type="button" @click="router.push({ name: 'home' })">
      <AppIcon name="home" :size="20" />
      Wróć na stronę główną
    </button>
  </main>
</template>

<style scoped>
.not-found {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  min-height: 60vh;
  padding: 40px 20px;
  text-align: center;
  color: var(--text-muted);
}

.not-found h1 {
  margin: 0;
  font-size: clamp(1.6rem, 4vw, 2.4rem);
  color: var(--text);
}

.not-found p {
  margin: 0;
}
</style>
