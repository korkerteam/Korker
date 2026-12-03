<script setup>
import AppIcon from '@/components/AppIcon.vue'

defineProps({
  conversations: {
    type: Array,
    default: () => [],
  },
})
defineEmits(['openChat', 'close'])
</script>

<template>
  <div class="list-header">
    <h2 class="list-header-title">Wiadomości</h2>
    <div class="header-actions">
      <button type="button" class="icon-btn" aria-label="Zamknij czat" @click="$emit('close')">
        <AppIcon name="close" :size="20" />
      </button>
    </div>
  </div>

  <div class="contact-list">
    <div v-if="conversations.length === 0" class="empty-state">
      <AppIcon name="forum" :size="44" />
      <span>Brak wiadomości</span>
    </div>
    <button
      v-for="c in conversations"
      :key="c.userId"
      type="button"
      class="contact-item"
      @click="$emit('openChat', c.userId)"
    >
      <div class="contact-item-left">
        <div class="contact-item-avatar" :style="{ background: c.avatarColor }">
          <img v-if="c.profilePicture" :src="c.profilePicture" :alt="c.name" class="avatar-img" />
          <span v-else>{{ c.name?.charAt(0) || '?' }}</span>
        </div>
        <div class="contact-item-info">
          <span class="contact-item-name">{{ c.name }}</span>
          <span class="contact-item-last">{{ c.lastMessage || '' }}</span>
        </div>
      </div>
      <div class="contact-item-right">
        <span class="contact-time">{{ c.lastTimeLabel }}</span>
        <span v-if="c.blockedByMe" class="blocked-badge">Zablokowany</span>
        <span v-if="c.unread > 0" class="unread-badge">{{ c.unread }}</span>
      </div>
    </button>
  </div>
</template>

<style scoped>
.list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  background: var(--accent);
  color: var(--accent-contrast);
  flex-shrink: 0;
  min-height: 64px;
}
.list-header-title {
  font-family: 'Horizon', sans-serif;
  font-size: 20px;
  font-weight: 400;
  margin: 0;
  letter-spacing: 0.5px;
}
.header-actions {
  display: flex;
  gap: 8px;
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
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  gap: 10px;
  color: var(--text-muted);
  font-size: 16px;
  padding: 40px 20px;
  text-align: center;
}
.contact-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  padding: 4px 0;
}
.contact-list::-webkit-scrollbar {
  width: 5px;
}
.contact-list::-webkit-scrollbar-track {
  background: transparent;
}
.contact-list::-webkit-scrollbar-thumb {
  background: var(--border-soft);
  border-radius: 4px;
}
.contact-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 14px 20px;
  border: none;
  background: transparent;
  cursor: pointer;
  text-align: left;
  font: inherit;
  transition: background 0.15s;
  border-bottom: 1px solid var(--border);
  color: var(--text);
}
.contact-item:hover {
  background: var(--surface-hover);
}
.contact-item:active {
  background: var(--surface-hover);
}
.contact-item-left {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  flex: 1;
}
.contact-item-avatar {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--accent-contrast);
  font-size: 20px;
  font-weight: 700;
  flex-shrink: 0;
  overflow: hidden;
  border: 1px solid var(--border-soft);
  text-shadow: 0 1px 2px color-mix(in srgb, var(--text-strong) 45%, transparent);
}
.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.contact-item-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.contact-item-name {
  font-size: 17px;
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.contact-item-last {
  font-size: 15px;
  color: var(--text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
  margin-top: 4px;
}
.contact-item-right {
  flex-shrink: 0;
  margin-left: 10px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}
.contact-time {
  font-size: 13px;
  color: var(--text-muted);
  white-space: nowrap;
}
.unread-badge {
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 12px;
  font-weight: 700;
  min-width: 20px;
  height: 20px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
}
.blocked-badge {
  background: var(--danger-soft);
  color: var(--danger);
  border: 1px solid var(--danger);
  font-size: 10px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: var(--radius-xs);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}
</style>
