<script setup>
import { ref, computed } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import { useAuth } from '@/composables/useAuth.js'

const props = defineProps({
  message: Object,
  contact: Object,
})

const emit = defineEmits(['edit', 'delete'])

const { user } = useAuth()

const DELETED_CONTENT = '[ Usunięto ]'

const isMine = computed(() => props.message?.sender_id === user.value?.id)
const isDeleted = computed(
  () => props.message?.content === DELETED_CONTENT && !props.message?.attachments?.length,
)
const isEdited = computed(() => !!props.message?.edited_at && !isDeleted.value)
const attachments = computed(() => (isDeleted.value ? [] : props.message?.attachments || []))
const isRead = computed(() => !!props.message?.read_at)

const MAX_EDIT_LENGTH = 500

const editing = ref(false)
const editText = ref('')
const showDeleteConfirm = ref(false)

const editOverLimit = computed(() => editText.value.length > MAX_EDIT_LENGTH)
const editCharsLeft = computed(() => MAX_EDIT_LENGTH - editText.value.length)

function startEdit() {
  editText.value = props.message?.content || ''
  editing.value = true
}

function cancelEdit() {
  editing.value = false
  editText.value = ''
}

function saveEdit() {
  if (!editText.value.trim() || editText.value.trim() === props.message?.content) {
    cancelEdit()
    return
  }
  if (editOverLimit.value) return
  emit('edit', { id: props.message.id, content: editText.value.trim() })
  editing.value = false
}

function confirmDelete() {
  showDeleteConfirm.value = true
}

function cancelDelete() {
  showDeleteConfirm.value = false
}

function executeDelete() {
  emit('delete', props.message.id)
  showDeleteConfirm.value = false
}

function formatTime(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function isImage(att) {
  return att.type?.startsWith('image/')
}

function formatSize(bytes) {
  if (!bytes) return ''
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}
</script>

<template>
  <div class="msg-row" :class="isMine ? 'msg-row-me' : 'msg-row-them'">
    <router-link
      v-if="!isMine"
      :to="'/user/' + (contact?.nickname || contact?.userId)"
      class="msg-avatar-link"
      @click.stop
    >
      <div class="msg-avatar" :style="{ background: contact?.avatarColor }">
        <img
          v-if="contact?.profilePicture"
          :src="contact.profilePicture"
          :alt="contact?.name"
          class="bubble-avatar-img"
        />
        <span v-else>{{ contact?.name?.charAt(0) || '?' }}</span>
      </div>
    </router-link>
    <div class="msg-body">
      <div v-if="editing" class="edit-area">
        <div class="edit-textarea-wrap">
          <textarea
            v-model="editText"
            class="edit-textarea"
            :class="{ 'textarea-over': editOverLimit }"
            aria-label="Edytuj wiadomość"
            rows="2"
          ></textarea>
          <span
            v-if="editText.length"
            class="edit-char-count"
            :class="{ 'char-count-over': editOverLimit }"
            >{{ editCharsLeft }}</span
          >
        </div>
        <div v-if="editOverLimit" class="edit-limit-warning">
          Maksymalnie {{ MAX_EDIT_LENGTH }} znaków
        </div>
        <div class="edit-actions">
          <button
            type="button"
            class="edit-btn save-btn"
            :disabled="editOverLimit"
            @click="saveEdit"
          >
            Zapisz
          </button>
          <button type="button" class="edit-btn cancel-btn" @click="cancelEdit">Anuluj</button>
        </div>
      </div>
      <div v-else class="bubble-row">
        <div class="bubble" :class="isMine ? 'bubble-mine' : 'bubble-them'">
          <template v-if="isDeleted">
            <div class="bubble-text bubble-deleted">Ta wiadomość została usunięta</div>
          </template>
          <template v-else>
            <template v-if="message?.content">
              <div class="bubble-text">{{ message.content }}</div>
            </template>
            <template v-if="attachments.length">
              <div class="attachments-grid">
                <template v-for="(att, i) in attachments" :key="i">
                  <a v-if="isImage(att)" :href="att.url" target="_blank" class="att-image-wrap">
                    <img :src="att.url" :alt="att.name" class="att-image" loading="lazy" />
                  </a>
                  <a v-else :href="att.url" target="_blank" class="att-file" download>
                    <AppIcon name="description" :size="20" />
                    <div class="att-file-info">
                      <span class="att-file-name">{{ att.name }}</span>
                      <span class="att-file-size">{{ formatSize(att.size) }}</span>
                    </div>
                  </a>
                </template>
              </div>
            </template>
          </template>
        </div>
        <div
          v-if="isMine && !isDeleted"
          class="msg-actions"
          :class="{ 'msg-actions-confirm': showDeleteConfirm }"
        >
          <button
            v-if="!showDeleteConfirm"
            type="button"
            class="action-btn"
            title="Edytuj"
            aria-label="Edytuj wiadomość"
            @click="startEdit"
          >
            <AppIcon name="edit" :size="18" />
          </button>
          <button
            v-if="!showDeleteConfirm"
            type="button"
            class="action-btn"
            title="Usuń"
            aria-label="Usuń wiadomość"
            @click="confirmDelete"
          >
            <AppIcon name="delete" :size="18" />
          </button>
          <div
            v-if="showDeleteConfirm"
            class="delete-confirm"
            role="group"
            aria-label="Potwierdź usunięcie wiadomości"
          >
            <span class="confirm-text">Usunąć?</span>
            <button type="button" class="confirm-yes" @click="executeDelete">Tak</button>
            <button type="button" class="confirm-no" @click="cancelDelete">Nie</button>
          </div>
        </div>
      </div>
      <span class="msg-time" :class="{ 'msg-time-right': isMine }">
        <AppIcon
          v-if="isMine"
          :name="isRead ? 'done_all' : 'done'"
          :size="16"
          :label="isRead ? 'Przeczytano' : 'Wysłano'"
          class="read-status"
          :class="{ 'read-status-read': isRead }"
        />
        {{ formatTime(message?.created_at) }}
        <span v-if="isEdited" class="msg-edited">(edytowano)</span>
      </span>
    </div>
  </div>
</template>

<style scoped>
.msg-row {
  display: flex;
  gap: 8px;
  max-width: 88%;
  position: relative;
}
.msg-row-them {
  align-self: flex-start;
}
.msg-row-me {
  align-self: flex-end;
  flex-direction: row-reverse;
}
.msg-avatar-link {
  display: block;
  line-height: 0;
  text-decoration: none;
  border-radius: 50%;
  flex-shrink: 0;
}
.msg-avatar-link:hover {
  opacity: 0.85;
}
.msg-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--accent-contrast);
  font-size: 15px;
  font-weight: 700;
  flex-shrink: 0;
  margin-top: 4px;
  overflow: hidden;
}
.bubble-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.msg-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.msg-row-me .msg-body {
  align-items: flex-end;
}
.bubble-row {
  display: flex;
  align-items: flex-end;
  flex-direction: column;
}
.bubble {
  padding: 12px 18px;
  border-radius: 18px;
  font-size: 16px;
  line-height: 1.5;
  word-wrap: break-word;
  overflow-wrap: break-word;
}
.bubble-them {
  background: var(--surface-strong);
  color: var(--text);
  border: 1px solid var(--border);
  border-bottom-left-radius: 5px;
}
.bubble-mine {
  background: var(--accent);
  color: var(--accent-contrast);
  border-bottom-right-radius: 5px;
}
.bubble-mine ::selection {
  background: color-mix(in srgb, var(--accent-contrast) 30%, transparent);
}
.msg-time {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: var(--text-muted);
  padding: 0 4px;
}
.msg-time-right {
  align-self: flex-end;
}
.read-status {
  color: var(--text-muted);
}
.read-status-read {
  color: var(--accent-strong);
}
.msg-edited {
  font-style: italic;
  font-size: 11px;
  opacity: 0.55;
  margin-left: 4px;
}
.msg-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  opacity: 0;
  transition: opacity 0.15s;
}
.msg-row-me:hover .msg-actions,
.msg-row-me:focus-within .msg-actions,
.msg-actions-confirm {
  opacity: 1;
}
@media (hover: none) {
  .msg-actions {
    opacity: 1;
  }
}
.action-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s;
  flex-shrink: 0;
}
.action-btn:hover {
  background: var(--surface-hover);
  color: var(--text);
}
.delete-confirm {
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--surface-strong);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: var(--radius-xs);
  padding: 4px 6px;
  box-shadow: var(--shadow-soft);
  white-space: nowrap;
}
.confirm-text {
  font-size: 12px;
  color: var(--danger);
  font-weight: 600;
}
.confirm-yes,
.confirm-no {
  min-width: 44px;
  min-height: 44px;
  border: none;
  border-radius: var(--radius-xs);
  padding: 10px 14px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.confirm-yes {
  background: var(--danger);
  color: var(--surface-strong);
}
.confirm-no {
  background: var(--surface-muted);
  color: var(--text);
}
.confirm-yes:hover {
  filter: brightness(0.92);
}
.confirm-no:hover {
  background: var(--surface-hover);
}
.bubble-text {
  white-space: pre-wrap;
  word-break: break-word;
}
.bubble-deleted {
  font-style: italic;
  opacity: 0.6;
  white-space: normal;
}
.attachments-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 6px;
}
.att-image-wrap {
  display: block;
  border-radius: 10px;
  overflow: hidden;
  line-height: 0;
}
.att-image-wrap:hover {
  opacity: 0.92;
}
.att-image {
  max-width: 280px;
  width: 100%;
  max-height: 300px;
  object-fit: cover;
  border-radius: 10px;
  display: block;
}
.att-file {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--radius-xs);
  text-decoration: none;
  transition: background 0.15s;
}
.bubble-mine .att-file {
  background: color-mix(in srgb, var(--accent-contrast) 15%, transparent);
  color: var(--accent-contrast);
}
.bubble-mine .att-file:hover {
  background: color-mix(in srgb, var(--accent-contrast) 25%, transparent);
}
.bubble-them .att-file {
  background: var(--surface-muted);
  color: var(--text);
}
.bubble-them .att-file:hover {
  background: var(--surface-hover);
}
.att-file-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.att-file-name {
  font-size: 14px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.att-file-size {
  font-size: 12px;
  opacity: 0.7;
}
.edit-area {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.edit-textarea {
  width: min(280px, 100%);
  box-sizing: border-box;
  border: 2px solid var(--accent);
  border-radius: var(--radius-sm);
  padding: 10px 14px;
  font-size: 16px;
  font-family: inherit;
  line-height: 1.5;
  resize: none;
  outline: none;
  background: var(--surface-strong);
  color: var(--text);
}
.edit-textarea:focus {
  box-shadow: 0 0 0 3px var(--accent-soft);
}
.edit-textarea:focus-visible {
  outline: 2px solid var(--accent-strong);
  outline-offset: 2px;
}
.edit-textarea.textarea-over {
  border-color: var(--danger);
  color: var(--danger);
}
.edit-textarea-wrap {
  position: relative;
}
.edit-char-count {
  position: absolute;
  bottom: 8px;
  right: 8px;
  font-size: 11px;
  color: var(--text-muted);
  pointer-events: none;
  line-height: 1;
}
.edit-char-count.char-count-over {
  color: var(--danger);
  font-weight: 600;
}
.edit-limit-warning {
  font-size: 12px;
  color: var(--danger);
  font-weight: 500;
}
.edit-actions {
  display: flex;
  gap: 6px;
}
.edit-btn {
  border: none;
  border-radius: var(--radius-xs);
  padding: 6px 16px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s;
}
.save-btn {
  background: var(--accent);
  color: var(--accent-contrast);
}
.save-btn:hover {
  background: var(--primary-hover);
}
.cancel-btn {
  background: var(--surface-muted);
  color: var(--text);
}
.cancel-btn:hover {
  background: var(--surface-hover);
}
</style>
