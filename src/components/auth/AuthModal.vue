<script setup>
import { computed, ref, nextTick, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '@/composables/useAuth.js'
import { translateAuthError } from '@/utils/authErrors.js'
import { upsertProfile } from '@/services/profileService.js'
import AppIcon from '@/components/AppIcon.vue'

const LIMITS = { name: 30, surname: 30 }

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'

const router = useRouter()

const emit = defineEmits(['close'])

const { signIn, signUp, authModalMode } = useAuth()

const isLogin = computed(() => authModalMode.value === 'login')
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const name = ref('')
const surname = ref('')
const error = ref('')
const success = ref('')
const submitting = ref(false)
const signupCompleted = ref(false)
const cardRef = ref(null)
const firstFieldRef = ref(null)

const passwordStrength = computed(() => {
  const value = password.value
  if (!value) return null

  let score = 0
  if (value.length >= 8) score += 1
  if (value.length >= 12) score += 1
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1
  if (/\d/.test(value)) score += 1
  if (/[^\w\s]/.test(value)) score += 1

  if (score <= 2) return { label: 'słabe', level: 'weak' }
  if (score <= 3) return { label: 'średnie', level: 'medium' }
  return { label: 'silne', level: 'strong' }
})

function messageFor(err) {
  const text = translateAuthError(err?.code ? err : err?.message || '')
  return text || 'Wystąpił błąd. Spróbuj ponownie.'
}

function toggleMode() {
  authModalMode.value = isLogin.value ? 'signup' : 'login'
  error.value = ''
  success.value = ''
  signupCompleted.value = false
  confirmPassword.value = ''
}

function handleKeydown(event) {
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
    return
  }
  if (event.key !== 'Tab' || !cardRef.value) return

  const nodes = Array.from(cardRef.value.querySelectorAll(FOCUSABLE)).filter(
    (node) => node.offsetParent !== null,
  )
  if (nodes.length === 0) return

  const first = nodes[0]
  const last = nodes[nodes.length - 1]

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeydown)
  nextTick(() => firstFieldRef.value?.focus())
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
})

async function handleSubmit() {
  error.value = ''
  success.value = ''

  if (signupCompleted.value) {
    emit('close')
    router.push({ path: '/', query: { panel: 'profile' } })
    return
  }

  email.value = email.value.trim()
  name.value = name.value.trim()
  surname.value = surname.value.trim()

  if (!email.value || !password.value) {
    error.value = 'Wypełnij wszystkie pola'
    return
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value)) {
    error.value = 'Podaj poprawny adres email (np. nazwa@domena.pl)'
    return
  }

  if (!isLogin.value && (!name.value || !surname.value)) {
    error.value = 'Wypełnij wszystkie pola'
    return
  }

  if (!isLogin.value && name.value.length > LIMITS.name) {
    error.value = `Imię może mieć maksymalnie ${LIMITS.name} znaków`
    return
  }
  if (!isLogin.value && surname.value.length > LIMITS.surname) {
    error.value = `Nazwisko może mieć maksymalnie ${LIMITS.surname} znaków`
    return
  }

  if (password.value.length < 6) {
    error.value = 'Hasło musi mieć co najmniej 6 znaków'
    return
  }

  if (!isLogin.value && password.value !== confirmPassword.value) {
    error.value = 'Hasła nie są identyczne'
    return
  }

  submitting.value = true
  try {
    if (isLogin.value) {
      await signIn(email.value, password.value)
      emit('close')
      router.push('/')
    } else {
      const data = await signUp(email.value, password.value, {
        data: { name: name.value, surname: surname.value },
      })
      const hasSession = !!data?.session
      signupCompleted.value = hasSession

      if (data?.user?.id) {
        try {
          await upsertProfile({ name: name.value, surname: surname.value }, data.user.id)
        } catch (profileError) {
          error.value = `Konto utworzone, ale nie udało się zapisać profilu: ${messageFor(profileError)}`
          return
        }
      }

      if (hasSession) {
        emit('close')
        router.push({ path: '/', query: { panel: 'profile' } })
      } else {
        success.value = 'Konto utworzone! Sprawdź email, aby potwierdzić rejestrację.'
      }
    }
  } catch (err) {
    error.value = messageFor(err)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="modal-overlay" @click.self="emit('close')">
    <div
      ref="cardRef"
      class="modal-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      :style="{ '--modal-w': isLogin ? '360px' : '460px' }"
    >
      <button class="close-btn" type="button" aria-label="Zamknij" @click="emit('close')">
        <AppIcon name="close" :size="20" />
      </button>

      <h2 id="auth-modal-title" class="modal-title">
        {{ isLogin ? 'Zaloguj się' : 'Zarejestruj się' }}
      </h2>

      <form class="auth-form" @submit.prevent="handleSubmit">
        <div class="field">
          <label for="email">Email</label>
          <input
            id="email"
            ref="firstFieldRef"
            v-model="email"
            type="email"
            placeholder="twoj@email.pl"
            autocomplete="email"
            maxlength="254"
          />
        </div>

        <div v-if="!isLogin" class="field-row">
          <div class="field">
            <label for="name">Imię</label>
            <input
              id="name"
              v-model="name"
              type="text"
              placeholder="Jan"
              autocomplete="given-name"
              :maxlength="LIMITS.name"
            />
          </div>
          <div class="field">
            <label for="surname">Nazwisko</label>
            <input
              id="surname"
              v-model="surname"
              type="text"
              placeholder="Kowalski"
              autocomplete="family-name"
              :maxlength="LIMITS.surname"
            />
          </div>
        </div>

        <div class="field">
          <label for="password">Hasło</label>
          <input
            id="password"
            v-model="password"
            type="password"
            placeholder="••••••"
            :autocomplete="isLogin ? 'current-password' : 'new-password'"
            maxlength="128"
          />
          <p
            v-if="!isLogin && passwordStrength"
            class="strength-hint"
            :class="'strength-' + passwordStrength.level"
            aria-live="polite"
          >
            Siła hasła: {{ passwordStrength.label }}
          </p>
        </div>

        <div v-if="!isLogin" class="field">
          <label for="confirm-password">Potwierdź hasło</label>
          <input
            id="confirm-password"
            v-model="confirmPassword"
            type="password"
            placeholder="••••••"
            autocomplete="new-password"
            maxlength="128"
          />
        </div>

        <p v-if="error" class="msg msg-error" role="alert">{{ error }}</p>
        <p v-if="success" class="msg msg-success" aria-live="polite">{{ success }}</p>

        <button class="btn btn-primary submit-btn" type="submit" :disabled="submitting">
          {{
            submitting
              ? 'Proszę czekać...'
              : signupCompleted
                ? 'Przejdź do profilu'
                : isLogin
                  ? 'Zaloguj się'
                  : 'Zarejestruj się'
          }}
        </button>
      </form>

      <p class="toggle-text">
        {{ isLogin ? 'Nie masz konta?' : 'Masz już konto?' }}
        <button class="toggle-link" type="button" @click="toggleMode">
          {{ isLogin ? 'Zarejestruj się' : 'Zaloguj się' }}
        </button>
      </p>
    </div>
  </div>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 16px;
  background: rgba(2, 6, 23, 0.6);
  backdrop-filter: blur(var(--overlay-blur));
}

.modal-card {
  position: relative;
  width: var(--modal-w, 380px);
  max-width: calc(100vw - 32px);
  padding: 32px 24px 28px;
  background: var(--surface-strong);
  color: var(--text);
  border: 1px solid var(--border-soft);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  max-height: calc(100vh - 32px);
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  transition: width 0.35s var(--motion-easing);
}

.close-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}

.close-btn:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.modal-title {
  margin: 0 0 28px;
  font-family: Inter, system-ui, sans-serif;
  font-size: 22px;
  font-weight: 700;
  color: var(--text);
  text-align: center;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.field label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.field input {
  width: 100%;
  padding: 12px 16px;
  border: 1.5px solid var(--border);
  border-radius: var(--radius-sm);
  font-family: Inter, system-ui, sans-serif;
  font-size: 15px;
  color: var(--text);
  background: var(--surface-soft);
  outline: none;
  transition:
    border-color 0.2s,
    box-shadow 0.2s;
}

.field input:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
  background: var(--surface-strong);
}

.field input:focus-visible {
  outline: 2px solid var(--accent-strong);
  outline-offset: 2px;
}

.field input::placeholder {
  color: var(--text-muted);
  opacity: 1;
}

.strength-hint {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.strength-weak {
  color: var(--danger);
}

.strength-medium {
  color: var(--warning);
}

.strength-strong {
  color: var(--success);
}

.msg {
  margin: 0;
  font-size: 13px;
  text-align: center;
  line-height: 1.4;
}

.msg-error {
  color: var(--danger);
}

.msg-success {
  color: var(--success);
}

.submit-btn {
  width: 100%;
  padding: 12px 24px;
  border-radius: var(--radius-pill);
  font-family: Inter, system-ui, sans-serif;
  font-size: 15px;
  font-weight: 700;
  box-shadow: var(--shadow-soft);
}

.submit-btn:hover:not(:disabled) {
  box-shadow: var(--shadow);
}

.submit-btn:active:not(:disabled) {
  box-shadow: var(--shadow-soft);
}

.submit-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.toggle-text {
  margin: 20px 0 0;
  font-size: 14px;
  text-align: center;
  color: var(--text-muted);
}

.toggle-link {
  background: none;
  border: none;
  color: var(--accent-strong);
  font-weight: 600;
  cursor: pointer;
  font-size: 14px;
  padding: 0;
  text-decoration: underline;
}

.toggle-link:hover {
  color: var(--accent);
}

input#password::placeholder,
input#confirm-password::placeholder {
  color: var(--text-muted);
}
</style>
