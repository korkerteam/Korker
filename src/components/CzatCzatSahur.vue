<script setup>
import { ref, computed, onMounted, onUnmounted, inject, watch, nextTick } from 'vue'
import { useAuth } from '@/composables/useAuth.js'
import { useMessaging } from '@/composables/useMessaging.js'
import ChatFab from './chat/ChatFab.vue'
import ChatContactList from './chat/ChatContactList.vue'
import ChatConversation from './chat/ChatConversation.vue'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

const { isAuthenticated, openAuthModal } = useAuth()
const {
  conversations,
  messages,
  loadingMessages,
  activeUserId,
  activeConversation,
  loadConversations,
  openConversation,
  closeConversation,
  sendMessage,
  isBlockedByMe,
} = useMessaging()

const { showChatGlobal: showChat, chatTargetUserId } = inject('globalChat', {
  showChatGlobal: ref(false),
  chatTargetUserId: ref(null),
})

const totalUnread = computed(() =>
  (conversations.value || []).reduce((sum, conversation) => sum + (conversation.unread || 0), 0),
)
const panel = ref(null)
let originalOverflow = ''
let lastFocused = null

watch(chatTargetUserId, (userId) => {
  if (userId) {
    handleOpenChat(userId)
    chatTargetUserId.value = null
  }
})

watch(showChat, async (open) => {
  if (typeof document === 'undefined') return
  document.body.style.overflow = open ? 'hidden' : originalOverflow

  if (open) {
    lastFocused = document.activeElement
    await nextTick()
    const target = panel.value?.querySelector(FOCUSABLE)
    ;(target || panel.value)?.focus?.()
  } else {
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus()
    lastFocused = null
  }
})

watch(
  () => isAuthenticated.value,
  (authenticated) => {
    if (authenticated) {
      loadConversations()
    }
  },
  { immediate: true },
)

function handleKeydown(event) {
  if (!showChat.value) return

  if (event.key === 'Escape') {
    event.preventDefault()
    handleClose()
    return
  }

  if (event.key !== 'Tab' || !panel.value) return

  const nodes = Array.from(panel.value.querySelectorAll(FOCUSABLE)).filter(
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
  originalOverflow = document.body.style.overflow || ''
  document.addEventListener('keydown', handleKeydown)
  if (isAuthenticated.value) {
    loadConversations()
  }
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
  document.body.style.overflow = originalOverflow
})

const list = computed(() => !activeUserId.value)
const hideFab = computed(() => showChat.value && !!activeUserId.value)
const activeBlocked = computed(() => activeUserId.value && isBlockedByMe(activeUserId.value))

function toggle() {
  if (!isAuthenticated.value) {
    openAuthModal()
    return
  }
  showChat.value = !showChat.value
  if (showChat.value) {
    loadConversations()
  } else {
    closeConversation()
  }
}

function handleOpenChat(userId) {
  if (!showChat.value) {
    showChat.value = true
  }
  openConversation(userId)
}

function handleBack() {
  loadConversations()
  closeConversation()
}

function handleClose() {
  showChat.value = false
  closeConversation()
}

async function handleSend(content, files) {
  await sendMessage(content, files)
}
</script>

<template>
  <ChatFab :unread-count="totalUnread" :hidden="hideFab" :expanded="showChat" @toggle="toggle" />
  <Transition name="fade">
    <div v-if="showChat" class="backdrop" aria-hidden="true" @click="handleClose"></div>
  </Transition>
  <Transition name="slide" appear>
    <div
      v-if="showChat"
      ref="panel"
      class="chat-drawer"
      role="dialog"
      aria-modal="true"
      aria-label="Czat"
      tabindex="-1"
      @click.stop
    >
      <ChatContactList
        v-if="list"
        :conversations="conversations"
        @open-chat="handleOpenChat"
        @close="handleClose"
      />
      <ChatConversation
        v-else
        :key="activeUserId"
        :messages="messages"
        :loading="loadingMessages"
        :contact="activeConversation"
        :blocked="activeBlocked"
        @back="handleBack"
        @close="handleClose"
        @send="handleSend"
      />
    </div>
  </Transition>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-backdrop);
  background: rgba(2, 6, 23, 0.45);
}
.chat-drawer {
  position: fixed;
  top: 0;
  right: 0;
  z-index: var(--z-drawer);
  width: min(400px, 100vw);
  max-width: 100vw;
  height: 100vh;
  height: 100dvh;
  background: var(--surface-strong);
  color: var(--text);
  box-shadow: var(--shadow);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.slide-enter-active {
  animation: slide-in 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.slide-leave-active {
  animation: slide-in 0.22s cubic-bezier(0.16, 1, 0.3, 1) reverse;
}
@keyframes slide-in {
  from {
    transform: translateX(100%);
  }
  to {
    transform: translateX(0);
  }
}
</style>
