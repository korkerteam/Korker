<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import { compressImage } from '@/utils/imageCompress.js'

const props = defineProps({
  modelValue: String,
})
const emit = defineEmits(['update:modelValue', 'send'])

const MAX_MESSAGE_LENGTH = 500
const MAX_FILE_SIZE = 5 * 1024 * 1024
const MAX_FILES = 10
const ACCEPT_TYPES = 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.zip,.rar,.7z'

const fileInput = ref(null)
const files = ref([])
const sending = ref(false)
const fileError = ref('')
const previewUrls = new Map()
let resetTimer = null

const overLimit = computed(() => val.value.length > MAX_MESSAGE_LENGTH)
const charsLeft = computed(() => MAX_MESSAGE_LENGTH - val.value.length)

const val = computed({
  get: () => props.modelValue ?? '',
  set: (v) => emit('update:modelValue', v),
})

function onkey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    send()
  }
}

function onPaste(e) {
  const items = e.clipboardData?.items
  if (!items) return
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile()
      if (file) addFile(file)
      e.preventDefault()
    }
  }
}

function triggerFilePicker() {
  fileInput.value?.click()
}

function fileTooLarge(name) {
  fileError.value = `Plik "${name}" przekracza limit ${formatSize(MAX_FILE_SIZE)}.`
}

async function addFile(f) {
  if (files.value.length >= MAX_FILES) {
    fileError.value = `Możesz dołączyć maksymalnie ${MAX_FILES} plików.`
    return
  }

  if (f.type.startsWith('image/')) {
    let compressed = null
    try {
      compressed = await compressImage(f, { maxWidth: 1920, maxHeight: 1920, maxSizeMB: 5 })
    } catch {
      fileError.value = `Nie udało się przetworzyć obrazu "${f.name}".`
      return
    }
    if (!compressed || compressed.size > MAX_FILE_SIZE) {
      fileTooLarge(f.name)
      return
    }
    if (files.value.length >= MAX_FILES) {
      fileError.value = `Możesz dołączyć maksymalnie ${MAX_FILES} plików.`
      return
    }
    files.value.push(compressed)
    fileError.value = ''
    return
  }

  if (f.size > MAX_FILE_SIZE) {
    fileTooLarge(f.name)
    return
  }

  files.value.push(f)
  fileError.value = ''
}

function onFileChange(e) {
  const selected = Array.from(e.target.files || [])
  fileError.value = ''
  for (const f of selected) addFile(f)
  e.target.value = ''
}

function revokePreview(file) {
  const url = previewUrls.get(file)
  if (url) {
    URL.revokeObjectURL(url)
    previewUrls.delete(file)
  }
}

function revokeAllPreviews() {
  for (const url of previewUrls.values()) URL.revokeObjectURL(url)
  previewUrls.clear()
}

function removeFile(index) {
  const [removed] = files.value.splice(index, 1)
  if (removed) revokePreview(removed)
  fileError.value = ''
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

function send() {
  if (sending.value) return
  if (!val.value.trim() && files.value.length === 0) return
  if (overLimit.value) return

  sending.value = true
  emit('send', val.value, [...files.value])

  revokeAllPreviews()
  files.value = []
  fileError.value = ''
  if (resetTimer) clearTimeout(resetTimer)
  resetTimer = setTimeout(() => {
    sending.value = false
    resetTimer = null
  }, 700)
}

function isImage(file) {
  return file.type?.startsWith('image/')
}

function getObjectUrl(file) {
  if (!previewUrls.has(file)) {
    previewUrls.set(file, URL.createObjectURL(file))
  }
  return previewUrls.get(file)
}

onBeforeUnmount(() => {
  if (resetTimer) clearTimeout(resetTimer)
  revokeAllPreviews()
})
</script>

<template>
  <div class="input-area">
    <div v-if="files.length" class="file-chips">
      <div v-for="(f, i) in files" :key="i" class="file-chip">
        <img v-if="isImage(f)" :src="getObjectUrl(f)" alt="" class="file-chip-thumb" />
        <AppIcon v-else name="description" :size="18" class="file-chip-icon" />
        <span class="file-chip-name">{{ f.name }}</span>
        <span class="file-chip-size">{{ formatSize(f.size) }}</span>
        <button
          type="button"
          class="file-chip-remove"
          :aria-label="`Usuń plik ${f.name}`"
          @click="removeFile(i)"
        >
          <AppIcon name="close" :size="18" />
        </button>
      </div>
    </div>
    <div v-if="fileError" class="limit-warning" role="status" aria-live="polite">
      {{ fileError }}
    </div>
    <div v-if="overLimit" class="limit-warning" aria-live="polite">
      Wiadomość może mieć maksymalnie {{ MAX_MESSAGE_LENGTH }} znaków
    </div>
    <div class="input-row">
      <button
        type="button"
        class="input-attach"
        aria-label="Załącz plik"
        title="Załącz plik"
        @click="triggerFilePicker"
      >
        <AppIcon name="attach_file" :size="20" />
      </button>
      <input
        ref="fileInput"
        type="file"
        multiple
        :accept="ACCEPT_TYPES"
        class="file-input-hidden"
        aria-label="Załącz plik"
        @change="onFileChange"
      />
      <div class="textarea-wrap">
        <textarea
          v-model="val"
          class="input-textarea"
          :class="{ 'textarea-over': overLimit }"
          aria-label="Treść wiadomości"
          placeholder="Napisz wiadomość..."
          rows="1"
          @keydown="onkey"
          @paste="onPaste"
        ></textarea>
        <span v-if="val.length" class="char-count" :class="{ 'char-count-over': overLimit }">{{
          charsLeft
        }}</span>
      </div>
      <button
        type="button"
        class="input-send"
        aria-label="Wyślij wiadomość"
        :disabled="(!val.trim() && !files.length) || sending || overLimit"
        @click="send"
      >
        <AppIcon v-if="!sending" name="send" :size="18" />
        <span v-else class="sending-spinner" aria-hidden="true"></span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.input-area {
  padding: 10px 14px 14px;
  border-top: 1px solid var(--border);
  background: var(--surface-strong);
  flex-shrink: 0;
}
.file-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.file-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-xs);
  padding: 6px 10px;
  font-size: 13px;
  max-width: 100%;
}
.file-chip-thumb {
  width: 28px;
  height: 28px;
  border-radius: 4px;
  object-fit: cover;
  flex-shrink: 0;
}
.file-chip-icon {
  color: var(--text-muted);
  flex-shrink: 0;
}
.file-chip-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 120px;
  color: var(--text);
}
.file-chip-size {
  color: var(--text-muted);
  flex-shrink: 0;
}
.file-chip-remove {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: none;
  background: var(--surface-muted);
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: 0;
}
.file-chip-remove:hover {
  background: var(--danger);
  color: var(--accent-contrast);
}
.input-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 4px 4px 4px 12px;
  box-shadow: var(--shadow-soft);
  transition: box-shadow 0.2s;
}
.input-row:focus-within {
  box-shadow: 0 0 0 3px var(--accent-soft);
}
.input-attach {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all 0.15s;
}
.input-attach:hover {
  background: var(--surface-hover);
  color: var(--accent-strong);
}
.file-input-hidden {
  display: none;
}
.limit-warning {
  font-size: 12px;
  color: var(--danger);
  text-align: right;
  margin-bottom: 4px;
  font-weight: 500;
}
.textarea-wrap {
  flex: 1;
  position: relative;
}
.input-textarea {
  width: 100%;
  border: none;
  background: transparent;
  font-size: 16px;
  color: var(--text);
  resize: none;
  padding: 10px 0;
  outline: none;
  max-height: 100px;
  min-height: 40px;
  line-height: 1.5;
  font-family: inherit;
  box-sizing: border-box;
}
.input-textarea:focus-visible {
  outline: 2px solid var(--accent-strong);
  outline-offset: 2px;
  border-radius: var(--radius-xs);
}
.input-textarea::placeholder {
  color: var(--text-muted);
}
.input-textarea.textarea-over {
  color: var(--danger);
}
.char-count {
  position: absolute;
  bottom: 4px;
  right: 4px;
  font-size: 11px;
  color: var(--text-muted);
  pointer-events: none;
  line-height: 1;
}
.char-count-over {
  color: var(--danger);
  font-weight: 600;
}
.input-send {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  background: var(--accent);
  color: var(--accent-contrast);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all 0.2s;
}
.input-send:hover {
  background: var(--primary-hover);
  transform: scale(1.05);
}
.input-send:active {
  transform: scale(0.92);
}
.input-send:disabled {
  background: var(--surface-muted);
  color: var(--text-muted);
  cursor: default;
  transform: none;
}
.sending-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid color-mix(in srgb, var(--accent-strong) 30%, transparent);
  border-top-color: var(--accent-strong);
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
