<script setup>
import { useRouter } from 'vue-router'
import { useAuth } from '@/composables/useAuth.js'
import AppIcon from '@/components/AppIcon.vue'
import { inject } from 'vue'

const emit = defineEmits(['login'])

const router = useRouter()
const notify = inject('notify', () => {})
const { isAuthenticated, profileData, profileName, profileInitial, signOut } = useAuth()

function goToOwnProfile() {
  const nickname = profileData.value?.nickname || profileName.value
  if (!nickname) return
  router.push('/user/' + encodeURIComponent(nickname))
}

async function handleSignOut() {
  try {
    await signOut()
  } catch (error) {
    console.error('Sign out failed:', error)
    notify('Nie udało się wylogować. Spróbuj ponownie.')
  }
}
</script>

<template>
  <div v-if="isAuthenticated" class="user-menu">
    <button
      v-if="profileData?.profile_picture"
      class="avatar-button"
      type="button"
      @click="goToOwnProfile"
      :aria-label="`Przejdź do profilu ${profileName}`"
    >
      <img :src="profileData.profile_picture" class="avatar" alt="" />
    </button>
    <button
      v-else
      class="user-avatar click"
      type="button"
      @click="goToOwnProfile"
      :aria-label="`Przejdź do profilu ${profileName || 'użytkownika'}`"
    >
      {{ profileInitial }}
    </button>
    <button
      @click="goToOwnProfile"
      class="user-email"
      type="button"
      :aria-label="`Profil: ${profileName}`"
    >
      {{ profileName }}
    </button>
    <button
      class="logout-btn"
      type="button"
      @click="handleSignOut"
      aria-label="Wyloguj się"
      title="Wyloguj się"
    >
      <AppIcon name="logout" :size="18" />
    </button>
  </div>
  <button v-else class="login-btn" type="button" aria-label="Zaloguj się" @click="emit('login')">
    <AppIcon name="login" :size="20" />
    <span class="login-label">Zaloguj się</span>
  </button>
</template>

<style scoped>
.user-menu {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: var(--radius-pill);
  background-color: var(--surface-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-soft);
}

.user-avatar,
.avatar-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid var(--border);
  padding: 0;
  background: var(--surface-strong);
  color: var(--text-strong);
  font-size: 0.95rem;
  font-weight: 700;
  flex-shrink: 0;
  overflow: hidden;
  cursor: pointer;
}

.user-avatar {
  background-color: var(--accent);
  color: var(--accent-contrast);
}

.avatar-button:hover,
.user-avatar:hover {
  border-color: var(--accent);
}

.avatar-button:active,
.user-avatar:active {
  transform: scale(0.96);
}

.user-email {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--text);
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border: none;
  background: transparent;
  padding: 8px 6px;
  border-radius: var(--radius-xs);
  cursor: pointer;
}

.user-email:hover {
  background: var(--surface-hover);
}

.logout-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent-strong);
  cursor: pointer;
}

.logout-btn:hover {
  background: var(--surface-hover);
}

.login-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 8px 18px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 0.95rem;
  font-weight: 700;
  cursor: pointer;
  box-shadow: var(--shadow-soft);
  white-space: nowrap;
}

.login-btn:hover {
  background: var(--primary-hover);
}

.click {
  cursor: pointer;
}

.avatar {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  display: block;
}

@media (max-width: 768px) {
  .user-menu {
    padding: 3px;
    gap: 2px;
  }

  .user-email {
    display: none;
  }

  .user-avatar,
  .avatar-button {
    width: 30px;
    height: 30px;
  }

  .logout-btn {
    width: 28px;
    height: 28px;
  }

  .login-btn {
    width: 40px;
    height: 40px;
    min-height: 40px;
    padding: 0;
    justify-content: center;
    border-radius: 50%;
  }

  .login-btn span:not(.material-symbols-rounded),
  .login-label {
    display: none;
  }
}
</style>
