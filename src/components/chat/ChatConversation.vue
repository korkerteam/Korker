<script setup>
import { ref, watch, nextTick, onMounted } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import ChatMessageBubble from './ChatMessageBubble.vue'
import ChatInputBar from './ChatInputBar.vue'
import { useMessaging } from '@/composables/useMessaging.js'

const props = defineProps({
  contact: Object,
  messages: Array,
  loading: Boolean,
  blocked: Boolean,
})
const emit = defineEmits(['back', 'close', 'send'])

const { editMessage, deleteMessage } = useMessaging()

const body = ref(null)
const newMsg = ref('')
const showScrollButton = ref(false)

function getDateKey(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function isNewDay(messages, index) {
  if (index === 0) return true
  const prev = getDateKey(messages[index - 1]?.created_at)
  const curr = getDateKey(messages[index]?.created_at)
  return prev !== curr
}

function formatDateDivider(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const diffDays = Math.round((today - target) / 86400000)

  if (diffDays === 0) return 'Dzisiaj'
  if (diffDays === 1) return 'Wczoraj'
  return d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })
}

function updateScrollState() {
  const el = body.value
  if (!el) return
  const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
  showScrollButton.value = distanceFromBottom > 120
}

function scrollDown() {
  nextTick(() =>
    requestAnimationFrame(() => {
      if (body.value) {
        body.value.scrollTop = body.value.scrollHeight
        showScrollButton.value = false
      }
    }),
  )
}

onMounted(() => scrollDown())

watch(
  () => props.messages,
  () => {
    if (!showScrollButton.value) scrollDown()
    else nextTick(updateScrollState)
  },
  { deep: false },
)

watch(
  () => props.loading,
  (loading) => {
    if (!loading) scrollDown()
  },
)

function handleSend(text, files) {
  if (!text?.trim() && (!files || files.length === 0)) return
  emit('send', text, files)
  newMsg.value = ''
}

function handleEdit({ id, content }) {
  editMessage(id, content)
}

function handleDelete(id) {
  deleteMessage(id)
}
</script>

<template>
  <div class="conversation-header">
    <button type="button" class="icon-btn" aria-label="Wróć do listy rozmów" @click="$emit('back')">
      <AppIcon name="arrow_back" :size="20" />
    </button>
    <router-link
      :to="'/user/' + (contact?.nickname || contact?.userId)"
      class="conversation-header-info"
      @click.stop
    >
      <div class="conversation-header-avatar" :style="{ background: contact?.avatarColor }">
        <img
          v-if="contact?.profilePicture"
          :src="contact.profilePicture"
          :alt="contact?.name"
          class="header-avatar-img"
        />
        <span v-else>{{ contact?.name?.charAt(0) || '?' }}</span>
      </div>
      <div class="conversation-header-meta">
        <span class="conversation-header-name">{{ contact?.name || 'Ładowanie...' }}</span>
      </div>
    </router-link>
    <button type="button" class="icon-btn" aria-label="Zamknij czat" @click="$emit('close')">
      <AppIcon name="close" :size="20" />
    </button>
  </div>
  <div
    ref="body"
    class="message-scroll"
    role="log"
    aria-live="polite"
    aria-relevant="additions"
    aria-label="Wiadomości"
    @scroll.passive="updateScrollState"
  >
    <div v-if="loading" class="loading-state">Ładowanie wiadomości...</div>
    <div v-else-if="!messages || messages.length === 0" class="empty-state">
      Brak wiadomości. Rozpocznij rozmowę!
    </div>
    <template v-for="(m, index) in messages" :key="m.id">
      <div v-if="isNewDay(messages, index)" class="date-divider">
        {{ formatDateDivider(m.created_at) }}
      </div>
      <ChatMessageBubble
        :message="m"
        :contact="contact"
        @edit="handleEdit"
        @delete="handleDelete"
      />
    </template>
  </div>
  <button
    v-if="showScrollButton"
    type="button"
    class="scroll-bottom"
    aria-label="Przewiń do najnowszych wiadomości"
    @click="scrollDown"
  >
    <AppIcon name="arrow_downward" :size="20" />
  </button>
  <div v-if="blocked" class="blocked-bar">
    Zablokowałeś tego użytkownika. Nie możesz wysyłać wiadomości.
  </div>
  <ChatInputBar v-else v-model="newMsg" @send="handleSend" />
</template>

<style scoped>
.conversation-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  background: var(--accent);
  color: var(--accent-contrast);
  flex-shrink: 0;
  min-height: 64px;
}
.icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: none;
  background: color-mix(in srgb, var(--accent-contrast) 20%, transparent);
  color: var(--accent-contrast);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background 0.2s;
}
.icon-btn:hover {
  background: color-mix(in srgb, var(--accent-contrast) 35%, transparent);
}
.icon-btn:active {
  transform: scale(0.92);
}
.conversation-header-info {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
  margin-left: 10px;
  text-decoration: none;
  color: inherit;
  cursor: pointer;
}
.conversation-header-avatar {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--accent-contrast);
  font-size: 18px;
  font-weight: 700;
  flex-shrink: 0;
  border: 1px solid var(--accent-contrast);
  overflow: hidden;
}
.header-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.conversation-header-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.conversation-header-name {
  font-size: 19px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.loading-state,
.empty-state {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  color: var(--text-muted);
  font-size: 16px;
  padding: 20px;
}
.date-divider {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  user-select: none;
  pointer-events: none;
}

.date-divider::before,
.date-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--border);
  margin: 0 12px;
}

.message-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 16px 16px 8px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--surface-soft);
}
.message-scroll::-webkit-scrollbar {
  width: 5px;
}
.message-scroll::-webkit-scrollbar-track {
  background: transparent;
}
.message-scroll::-webkit-scrollbar-thumb {
  background: var(--border-soft);
  border-radius: 4px;
}
.scroll-bottom {
  position: absolute;
  right: 18px;
  bottom: 96px;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: var(--surface-strong);
  color: var(--accent-strong);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: var(--shadow-soft);
  transition: all var(--motion-fast) ease;
}
.scroll-bottom:hover {
  background: var(--surface-muted);
}
.blocked-bar {
  padding: 14px 20px;
  text-align: center;
  font-size: 14px;
  font-weight: 500;
  color: var(--danger);
  background: var(--danger-soft);
  border-top: 1px solid var(--danger);
  flex-shrink: 0;
}
</style>
