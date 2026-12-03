import { ref, computed, watch } from 'vue'
import { supabase } from '@/lib/supabase.js'
import { useAuth } from './useAuth.js'
import { getBlockedIds, getBlockingMeIds, getBlockedPeriods } from '@/services/blockService.js'
import { notifyNewMessage } from '@/services/emailNotifications.js'

const ATTACHMENT_BUCKET = 'profile_pictures'
const DELETED_CONTENT = '[ Usunięto ]'
const MAX_MESSAGE_LENGTH = 500
const MAX_NOTIFICATIONS = 40
const MAX_PROFILE_CACHE_ENTRIES = 200
const MIN_SEARCH_LENGTH = 2
const MAX_SEARCH_LENGTH = 80

const conversations = ref([])
const messages = ref([])
const loadingMessages = ref(false)
const activeUserId = ref(null)
const searchResults = ref([])
const searchLoading = ref(false)
const currentContact = ref(null)
const lastIncomingMessage = ref(null)
const notifications = ref([])
const nextNotificationId = ref(1)

let realtimeChannels = []
let realtimeUserId = null
let openConversationRequestId = 0
let searchRequestId = 0

const profileCache = new Map()
const blockedIds = ref(new Set())
const blockingMeIds = ref(new Set())
const blockedPeriods = ref([])

function isImageFile(type) {
  return type?.startsWith('image/')
}

function getAttachmentUrl(path) {
  const { data } = supabase.storage.from(ATTACHMENT_BUCKET).getPublicUrl(path)
  return data.publicUrl
}

function stringToColor(str) {
  if (typeof document === 'undefined') return '#4f75c7'
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash)
  }
  const isHighContrast = document.documentElement.getAttribute('data-contrast') === 'high'
  const colors = isHighContrast
    ? ['#f2b500', '#ffcf33', '#ffd84d', '#ffde66', '#ffe27f', '#f9dc76', '#f7d96e', '#fce491']
    : ['#4f75c7', '#4f75c7', '#4f75c7', '#4f75c7', '#4f75c7', '#4f75c7', '#4f75c7', '#4f75c7']
  return colors[Math.abs(hash) % colors.length]
}

function formatRelativeTime(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  const now = new Date()
  const diff = now - d
  const mins = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (mins < 1) return 'teraz'
  if (mins < 60) return `${mins} min temu`
  if (hours < 24) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (days === 1) return 'wczoraj'
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

export function getDisplayName(profile) {
  if (!profile) return 'Nieznany'
  const fullName = [profile.name, profile.surname].filter(Boolean).join(' ')
  const nick = profile.nickname
  if (fullName && nick && fullName !== nick) return `${fullName} (${nick})`
  return fullName || nick || 'Nieznany'
}

function makeContact(userId, profile) {
  return {
    userId,
    nickname: profile?.nickname || null,
    name: getDisplayName(profile),
    avatarColor: stringToColor(userId),
    profilePicture: profile?.profile_picture || null,
  }
}

function updateConversationUnread(userId, unreadCount) {
  if (!Array.isArray(conversations.value)) return
  const idx = conversations.value.findIndex((conversation) => conversation.userId === userId)
  if (idx < 0) return

  const arr = [...conversations.value]
  arr[idx] = { ...arr[idx], unread: unreadCount }
  conversations.value = arr
}

function setProfileCache(authId, value) {
  if (!authId) return
  if (profileCache.has(authId)) profileCache.delete(authId)
  profileCache.set(authId, value)
  while (profileCache.size > MAX_PROFILE_CACHE_ENTRIES) {
    const oldest = profileCache.keys().next().value
    profileCache.delete(oldest)
  }
}

async function getProfileByAuthId(authId) {
  if (!authId) return null
  if (profileCache.has(authId)) return profileCache.get(authId)
  const { data, error } = await supabase
    .from('users')
    .select('nickname, name, surname, profile_picture')
    .eq('auth_id', authId)
    .maybeSingle()
  const result = error || !data ? null : data
  setProfileCache(authId, result)
  return result
}

function isMessageDeleted(msg) {
  return msg?.content === DELETED_CONTENT && !msg?.attachments?.length
}

function isMessageBlocked(msg, myId) {
  const senderId = msg.sender_id
  if (senderId === myId) return false

  const periods = blockedPeriods.value.filter((p) => p.blocked_id === senderId)
  if (!periods.length) return false

  const msgTime = new Date(msg.created_at).getTime()
  if (!Number.isFinite(msgTime)) return false

  // A pair can have several block/unblock periods (re-block creates a new
  // period). The message is hidden only when it falls inside any of them.
  return periods.some((period) => {
    const blockedAt = new Date(period.blocked_at).getTime()
    if (!Number.isFinite(blockedAt) || msgTime < blockedAt) return false

    if (period.unblocked_at) {
      const unblockedAt = new Date(period.unblocked_at).getTime()
      if (Number.isFinite(unblockedAt) && msgTime >= unblockedAt) return false
    }

    return true
  })
}

function filterMessages(msgs, myId) {
  return (Array.isArray(msgs) ? msgs : []).filter((msg) => !isMessageBlocked(msg, myId))
}

/**
 * Surface message validation/transport failures to the UI without changing the
 * boolean contract of the public actions. Listen for `korker-chat-error`.
 */
function reportMessageError(message, code = 'message_error') {
  if (import.meta.env?.DEV) {
    // Keep production consoles clean; the event below is the UI-facing channel.
    console.warn('[chat]', code)
  }
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(new CustomEvent('korker-chat-error', { detail: { message, code } }))
  }
  return false
}

function sanitizeSearchQuery(query) {
  if (typeof query !== 'string') return ''
  return query
    .trim()
    .replace(/[^\p{L}\p{N}\s._-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, MAX_SEARCH_LENGTH)
    .trim()
}

function addRealtimeListener(channel, event, handler) {
  channel.on('postgres_changes', event, handler)
}

export function useMessaging() {
  const { user } = useAuth()

  const activeConversation = computed(() => {
    if (!activeUserId.value) return null
    const list = Array.isArray(conversations.value) ? conversations.value : []
    const found = list.find((c) => c.userId === activeUserId.value)
    return found || currentContact.value
  })

  /**
   * Load the conversation list (latest message per peer).
   * Failures leave the previous list intact; an empty result clears it.
   */
  async function loadConversations() {
    if (!user.value) {
      conversations.value = []
      return
    }

    const { data, error } = await supabase
      .from('messages')
      .select('sender_id, receiver_id, content, created_at, read_at, attachments')
      .or(`sender_id.eq.${user.value.id},receiver_id.eq.${user.value.id}`)
      .order('created_at', { ascending: false })

    if (error) {
      console.warn('[chat] Could not load conversations:', error.code || error.name || 'error')
      return
    }

    if (!Array.isArray(data) || data.length === 0) {
      conversations.value = []
      return
    }

    const groups = {}
    for (const msg of data) {
      const otherId = msg.sender_id === user.value.id ? msg.receiver_id : msg.sender_id
      if (!otherId) continue

      const isFromBlocked = msg.sender_id !== user.value.id && isMessageBlocked(msg, user.value.id)
      if (isFromBlocked) continue

      if (!groups[otherId]) {
        const displayText = isMessageDeleted(msg)
          ? ''
          : msg.content || (msg.attachments?.length ? '[Załącznik]' : '')
        groups[otherId] = {
          userId: otherId,
          lastMessage: displayText,
          lastTime: msg.created_at,
          lastTimeLabel: formatRelativeTime(msg.created_at),
          unread: 0,
        }
      }
      if (msg.receiver_id === user.value.id && msg.read_at === null && !isMessageDeleted(msg)) {
        groups[otherId].unread++
      }
    }

    const enriched = await Promise.all(
      Object.values(groups).map(async (g) => {
        const profile = await getProfileByAuthId(g.userId)
        return {
          ...g,
          ...makeContact(g.userId, profile),
          blockedByMe: blockedIds.value.has(g.userId),
        }
      }),
    )

    enriched.sort((a, b) => new Date(b.lastTime) - new Date(a.lastTime))

    conversations.value = enriched
  }

  /**
   * Open a conversation with another user.
   *
   * A monotonically increasing request id guards against the classic race:
   * opening A then quickly B must never let A's slower response overwrite B.
   * Only the latest request is allowed to update messages/loading/contact or
   * mark messages as read.
   */
  async function openConversation(otherUserId) {
    if (!user.value || !otherUserId) return
    if (blockingMeIds.value.has(otherUserId)) {
      messages.value = []
      loadingMessages.value = false
      return
    }

    const requestId = ++openConversationRequestId
    activeUserId.value = otherUserId
    loadingMessages.value = true
    messages.value = []

    const list = Array.isArray(conversations.value) ? conversations.value : []
    const found = list.find((c) => c.userId === otherUserId)
    if (found) {
      currentContact.value = found
    } else {
      const profile = await getProfileByAuthId(otherUserId)
      if (requestId !== openConversationRequestId) return
      currentContact.value = makeContact(otherUserId, profile)
    }

    const uid = user.value.id
    const filter = `and(sender_id.eq.${uid},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${uid})`

    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .or(filter)
      .order('created_at', { ascending: true })

    if (requestId !== openConversationRequestId) return

    if (error) {
      console.warn('[chat] Could not open conversation:', error.code || error.name || 'error')
      loadingMessages.value = false
      return
    }

    messages.value = filterMessages(data, uid)
    loadingMessages.value = false

    await markAsRead(otherUserId)
  }

  function closeConversation() {
    openConversationRequestId += 1
    activeUserId.value = null
    messages.value = []
    currentContact.value = null
    loadingMessages.value = false
  }

  async function uploadAttachments(files) {
    if (!files || files.length === 0 || !user.value) return []
    const uploaded = []
    for (const file of files) {
      const ext = file.name.split('.').pop()
      const path = `chat/${user.value.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      const { error } = await supabase.storage.from(ATTACHMENT_BUCKET).upload(path, file)
      if (error) {
        console.warn('[chat] Attachment upload failed:', error.code || error.name || 'error')
        continue
      }
      uploaded.push({
        name: file.name,
        size: file.size,
        type: file.type,
        path,
        url: getAttachmentUrl(path),
      })
    }
    return uploaded
  }

  async function sendMessage(content, files) {
    if (!user.value || !activeUserId.value) return false
    if (!content?.trim() && (!files || files.length === 0)) return false
    if (typeof content === 'string' && content.length > MAX_MESSAGE_LENGTH) {
      return reportMessageError(
        `Wiadomość może mieć maksymalnie ${MAX_MESSAGE_LENGTH} znaków`,
        'message_too_long',
      )
    }
    if (blockedIds.value.has(activeUserId.value)) {
      return reportMessageError('Nie możesz pisać do zablokowanego użytkownika', 'user_blocked')
    }

    const attachments = files?.length ? await uploadAttachments(files) : []

    const { data, error } = await supabase
      .from('messages')
      .insert({
        sender_id: user.value.id,
        receiver_id: activeUserId.value,
        content: content?.trim() || '',
        attachments: attachments.length ? attachments : null,
      })
      .select()
      .single()

    if (error) {
      console.warn('[chat] Could not send message:', error.code || error.name || 'error')
      return false
    }

    messages.value = [...messages.value, data]

    const displayText = data.content || (data.attachments?.length ? '[Załącznik]' : '')

    const convIdx = conversations.value.findIndex((c) => c.userId === activeUserId.value)
    if (convIdx >= 0) {
      const updated = {
        ...conversations.value[convIdx],
        lastMessage: displayText,
        lastTime: data.created_at,
        lastTimeLabel: formatRelativeTime(data.created_at),
      }
      const arr = [...conversations.value]
      arr.splice(convIdx, 1)
      arr.unshift(updated)
      conversations.value = arr
    } else {
      const profile = await getProfileByAuthId(activeUserId.value)
      const entry = {
        ...makeContact(activeUserId.value, profile),
        lastMessage: displayText,
        lastTime: data.created_at,
        lastTimeLabel: formatRelativeTime(data.created_at),
        unread: 0,
        blockedByMe: blockedIds.value.has(activeUserId.value),
      }
      conversations.value = [entry, ...conversations.value]
    }

    return true
  }

  async function editMessage(messageId, newContent) {
    if (!user.value || !messageId) return false
    if (typeof newContent !== 'string' || !newContent.trim()) return false
    if (newContent.length > MAX_MESSAGE_LENGTH) {
      return reportMessageError(
        `Wiadomość może mieć maksymalnie ${MAX_MESSAGE_LENGTH} znaków`,
        'message_too_long',
      )
    }

    const { data, error } = await supabase
      .from('messages')
      .update({ content: newContent.trim(), edited_at: new Date().toISOString() })
      .eq('id', messageId)
      .eq('sender_id', user.value.id)
      .select()
      .single()

    if (error || !data) {
      console.warn('[chat] Could not edit message:', error?.code || 'no rows updated')
      return false
    }

    messages.value = messages.value.map((m) =>
      m.id === messageId ? { ...m, content: newContent.trim(), edited_at: data.edited_at } : m,
    )

    const msg = messages.value.find((m) => m.id === messageId)
    if (msg) {
      const otherId = msg.receiver_id === user.value.id ? msg.sender_id : msg.receiver_id
      const convIdx = conversations.value.findIndex((c) => c.userId === otherId)
      if (convIdx >= 0) {
        const arr = [...conversations.value]
        arr[convIdx] = { ...arr[convIdx], lastMessage: newContent.trim() }
        conversations.value = arr
      }
    }

    return true
  }

  async function deleteMessage(messageId) {
    if (!user.value || !messageId) return false

    const { data, error } = await supabase
      .from('messages')
      .update({ content: DELETED_CONTENT, attachments: null })
      .eq('id', messageId)
      .eq('sender_id', user.value.id)
      .select()
      .single()

    if (error || !data) {
      console.warn('[chat] Could not delete message:', error?.code || 'no rows updated')
      return false
    }

    const deleted = messages.value.find((m) => m.id === messageId)
    if (deleted) {
      messages.value = messages.value.map((m) =>
        m.id === messageId ? { ...m, content: DELETED_CONTENT, attachments: null } : m,
      )

      const otherId =
        deleted.receiver_id === user.value.id ? deleted.sender_id : deleted.receiver_id
      const convIdx = conversations.value.findIndex((c) => c.userId === otherId)
      if (convIdx >= 0) {
        const remaining = messages.value.filter(
          (m) =>
            !isMessageDeleted(m) &&
            ((m.sender_id === user.value.id && m.receiver_id === otherId) ||
              (m.sender_id === otherId && m.receiver_id === user.value.id)),
        )
        const lastMsg = remaining[remaining.length - 1]
        const arr = [...conversations.value]
        arr[convIdx] = {
          ...arr[convIdx],
          lastMessage: lastMsg ? lastMsg.content : '',
          lastTime: lastMsg ? lastMsg.created_at : '',
          lastTimeLabel: lastMsg ? formatRelativeTime(lastMsg.created_at) : '',
        }
        conversations.value = arr
      }
    }

    return true
  }

  async function deleteConversation(otherUserId) {
    if (!user.value || !otherUserId) return false

    const { error } = await supabase
      .from('messages')
      .delete()
      .or(
        `and(sender_id.eq.${user.value.id},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${user.value.id})`,
      )

    if (error) {
      console.warn('[chat] Could not delete conversation:', error.code || error.name || 'error')
      return false
    }

    messages.value = messages.value.filter(
      (m) =>
        !(
          (m.sender_id === user.value.id && m.receiver_id === otherUserId) ||
          (m.sender_id === otherUserId && m.receiver_id === user.value.id)
        ),
    )

    conversations.value = conversations.value.filter((c) => c.userId !== otherUserId)

    if (activeUserId.value === otherUserId) {
      activeUserId.value = null
      currentContact.value = null
    }

    return true
  }

  async function markAsRead(otherUserId) {
    if (!user.value || !otherUserId) return

    await supabase
      .from('messages')
      .update({ read_at: new Date().toISOString() })
      .eq('receiver_id', user.value.id)
      .eq('sender_id', otherUserId)
      .is('read_at', null)

    updateConversationUnread(otherUserId, 0)
  }

  /**
   * Search users by nickname/name/surname.
   * Input is sanitized (PostgREST `or` separator characters removed) and short
   * queries are ignored to avoid unbounded/expensive scans. Stale responses are
   * discarded with a request id.
   */
  async function searchUsers(query) {
    const safeQuery = sanitizeSearchQuery(query)
    if (!user.value || safeQuery.length < MIN_SEARCH_LENGTH) {
      searchRequestId += 1
      searchResults.value = []
      searchLoading.value = false
      return
    }

    const requestId = ++searchRequestId
    searchLoading.value = true
    const { data, error } = await supabase
      .from('users')
      .select('auth_id, nickname, name, surname, profile_picture')
      .or(`nickname.ilike.%${safeQuery}%,name.ilike.%${safeQuery}%,surname.ilike.%${safeQuery}%`)
      .neq('auth_id', user.value.id)
      .limit(20)

    if (requestId !== searchRequestId) return

    if (error) {
      console.warn('[chat] User search failed:', error.code || error.name || 'error')
      searchResults.value = []
      searchLoading.value = false
      return
    }

    searchResults.value = (data || [])
      .filter((u) => !blockedIds.value.has(u.auth_id) && !blockingMeIds.value.has(u.auth_id))
      .map((u) => ({
        userId: u.auth_id,
        nickname: u.nickname || null,
        name: u.nickname || [u.name, u.surname].filter(Boolean).join(' '),
        avatarColor: stringToColor(u.auth_id),
        profilePicture: u.profile_picture || null,
      }))
    searchLoading.value = false
  }

  function clearSearch() {
    searchRequestId += 1
    searchResults.value = []
    searchLoading.value = false
  }

  async function getSenderDisplayName(senderId) {
    if (!senderId) return 'Nieznany'

    const existing = conversations.value.find((conversation) => conversation.userId === senderId)
    if (existing?.name) return existing.name

    const profile = await getProfileByAuthId(senderId)
    return getDisplayName(profile)
  }

  async function addChatNotification(msg) {
    if (!msg || !msg.sender_id) return
    if (notifications.value.some((n) => n.id === msg.id)) return

    const senderId = msg.sender_id
    const preview = msg.content || (msg.attachments?.length ? '[Załącznik]' : '[Nowa wiadomość]')
    const senderName = await getSenderDisplayName(senderId)
    const timestamp = 'Teraz'

    notifications.value = [
      {
        id: msg.id || nextNotificationId.value,
        senderId,
        message: preview,
        sender: senderName,
        time: timestamp,
        isRead: false,
      },
      ...notifications.value,
    ].slice(0, MAX_NOTIFICATIONS)

    if (!msg.id) {
      nextNotificationId.value += 1
    }

    if (user.value?.email) {
      // Fire-and-forget: email failures must never break the chat UI.
      try {
        notifyNewMessage(user.value.email, senderName, preview, senderId)?.catch?.(() => {})
      } catch {}
    }
  }

  function markNotificationRead(id) {
    const notif = notifications.value.find((n) => n.id === id)
    if (notif) {
      notif.isRead = true
    }
  }

  function clearNotifications() {
    notifications.value = []
  }

  function setupRealtime() {
    if (!user.value) return
    if (realtimeChannels.length > 0 && realtimeUserId === user.value.id) return
    if (realtimeChannels.length > 0) teardownRealtime()

    const uid = user.value.id
    realtimeUserId = uid

    async function handleIncomingMessage(msg) {
      if (!user.value || !msg) return

      const involvesMe = msg.sender_id === user.value.id || msg.receiver_id === user.value.id
      if (!involvesMe) return

      if (isMessageBlocked(msg, user.value.id)) return

      if (
        activeUserId.value &&
        ((msg.sender_id === user.value.id && msg.receiver_id === activeUserId.value) ||
          (msg.sender_id === activeUserId.value && msg.receiver_id === user.value.id))
      ) {
        if (!messages.value.some((m) => m.id === msg.id)) {
          messages.value = [...messages.value, msg]
        }
      }

      const otherId = msg.sender_id === user.value.id ? msg.receiver_id : msg.sender_id
      if (!otherId) return

      const isIncoming = msg.receiver_id === user.value.id && msg.sender_id !== user.value.id
      if (isIncoming && !isMessageDeleted(msg)) {
        lastIncomingMessage.value = msg
        if (msg.sender_id !== activeUserId.value) {
          await addChatNotification(msg)
        }
      }

      const idx = conversations.value.findIndex((c) => c.userId === otherId)

      const displayText = isMessageDeleted(msg)
        ? ''
        : msg.content || (msg.attachments?.length ? '[Załącznik]' : '')

      if (idx >= 0) {
        const isUnread = msg.receiver_id === user.value.id && otherId !== activeUserId.value
        const updated = {
          ...conversations.value[idx],
          lastMessage: displayText,
          lastTime: msg.created_at,
          lastTimeLabel: formatRelativeTime(msg.created_at),
        }
        if (isUnread) updated.unread = (updated.unread || 0) + 1
        const arr = [...conversations.value]
        arr.splice(idx, 1)
        arr.unshift(updated)
        conversations.value = arr
      } else {
        const profile = await getProfileByAuthId(otherId)
        const isUnread = msg.receiver_id === user.value.id && otherId !== activeUserId.value
        const entry = {
          ...makeContact(otherId, profile),
          lastMessage: displayText,
          lastTime: msg.created_at,
          lastTimeLabel: formatRelativeTime(msg.created_at),
          unread: isUnread ? 1 : 0,
          blockedByMe: blockedIds.value.has(otherId),
        }
        conversations.value = [entry, ...conversations.value]
      }
    }

    function handleUpdatedMessage(msg) {
      if (!user.value || !msg) return
      const involvesMe = msg.sender_id === user.value.id || msg.receiver_id === user.value.id
      if (!involvesMe) return

      if (isMessageBlocked(msg, user.value.id)) return

      const isDeleted = isMessageDeleted(msg)

      messages.value = messages.value.map((m) =>
        m.id === msg.id
          ? { ...m, content: msg.content, attachments: msg.attachments, edited_at: msg.edited_at }
          : m,
      )

      if (isDeleted) {
        const otherId = msg.sender_id === user.value.id ? msg.receiver_id : msg.sender_id
        const convIdx = conversations.value.findIndex((c) => c.userId === otherId)
        if (convIdx >= 0) {
          const remaining = messages.value.filter(
            (m) =>
              !isMessageDeleted(m) &&
              ((m.sender_id === user.value.id && m.receiver_id === otherId) ||
                (m.sender_id === otherId && m.receiver_id === user.value.id)),
          )
          const lastMsg = remaining[remaining.length - 1]
          const arr = [...conversations.value]
          arr[convIdx] = {
            ...arr[convIdx],
            lastMessage: lastMsg ? lastMsg.content : '',
            lastTime: lastMsg ? lastMsg.created_at : '',
            lastTimeLabel: lastMsg ? formatRelativeTime(lastMsg.created_at) : '',
          }
          conversations.value = arr
        }
      } else {
        const otherId = msg.sender_id === user.value.id ? msg.receiver_id : msg.sender_id
        const convIdx = conversations.value.findIndex((c) => c.userId === otherId)
        if (convIdx >= 0) {
          const arr = [...conversations.value]
          arr[convIdx] = { ...arr[convIdx], lastMessage: msg.content }
          conversations.value = arr
        }
      }
    }

    // PostgREST realtime accepts one filter per subscription. Subscribe twice
    // (as sender and as receiver) so RLS and network traffic stay scoped to
    // this user instead of broadcasting every message in the table.
    const receiverChannel = supabase.channel(`messages-realtime:receiver:${uid}`).on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `receiver_id=eq.${uid}`,
      },
      (payload) => handleIncomingMessage(payload.new),
    )
    addRealtimeListener(
      receiverChannel,
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'messages',
        filter: `receiver_id=eq.${uid}`,
      },
      (payload) => handleUpdatedMessage(payload.new),
    )

    const senderChannel = supabase.channel(`messages-realtime:sender:${uid}`).on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `sender_id=eq.${uid}`,
      },
      (payload) => handleIncomingMessage(payload.new),
    )
    addRealtimeListener(
      senderChannel,
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'messages',
        filter: `sender_id=eq.${uid}`,
      },
      (payload) => handleUpdatedMessage(payload.new),
    )

    realtimeChannels = [receiverChannel, senderChannel]
    for (const channel of realtimeChannels) {
      channel.subscribe((status) => {
        if (status === 'CHANNEL_ERROR') {
          console.warn('[chat] Realtime channel error; Supabase will retry')
        }
      })
    }
  }

  function teardownRealtime() {
    for (const channel of realtimeChannels) {
      supabase.removeChannel(channel)
    }
    realtimeChannels = []
    realtimeUserId = null
  }

  async function refreshBlockedIds() {
    if (!user.value) {
      blockedIds.value = new Set()
      blockingMeIds.value = new Set()
      blockedPeriods.value = []
      profileCache.clear()
      return
    }
    try {
      const [b, bm, periods] = await Promise.all([
        getBlockedIds(),
        getBlockingMeIds(),
        getBlockedPeriods(),
      ])
      blockedIds.value = new Set(b)
      blockingMeIds.value = new Set(bm)
      blockedPeriods.value = periods
    } catch (error) {
      console.warn('[chat] Could not refresh block list:', error?.code || error?.name || 'error')
    }
  }

  function isBlockedByMe(userId) {
    return blockedIds.value.has(userId)
  }

  function isBlockingMe(userId) {
    return blockingMeIds.value.has(userId)
  }

  watch(
    () => user.value?.id,
    (userId) => {
      if (userId) {
        refreshBlockedIds()
        setupRealtime()
      } else {
        blockedIds.value = new Set()
        blockingMeIds.value = new Set()
        blockedPeriods.value = []
        profileCache.clear()
        teardownRealtime()
      }
    },
    { immediate: true },
  )

  return {
    conversations,
    messages,
    loadingMessages,
    activeUserId,
    activeConversation,
    searchResults,
    searchLoading,
    loadConversations,
    openConversation,
    closeConversation,
    sendMessage,
    editMessage,
    deleteMessage,
    deleteConversation,
    markAsRead,
    searchUsers,
    clearSearch,
    notifications,
    markNotificationRead,
    clearNotifications,
    lastIncomingMessage,
    setupRealtime,
    teardownRealtime,
    refreshBlockedIds,
    isBlockedByMe,
    isBlockingMe,
  }
}
