<script setup>
import { ref } from 'vue'

const props = defineProps({
  availability: { type: Object, default: () => ({}) },
  readonly: { type: Boolean, default: false },
})

const emit = defineEmits(['update:availability'])

const dayKeys = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela']
const dayAbbr = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd']

const mirrorWeekdays = ref(false)
const isDragging = ref(false)
const dragMode = ref(null)
const gridRef = ref(null)

const visibleHours = Array.from({ length: 24 }, (_, h) => h)

function getSlotLabel(hour) {
  return `${String(hour).padStart(2, '0')}:00-${String((hour + 1) % 24).padStart(2, '0')}:00`
}

function isCellSelected(day, hour) {
  return (props.availability?.[day] || []).includes(getSlotLabel(hour))
}

function applyCellState(availability, day, hour, selected) {
  const avail = { ...(availability || {}) }
  if (!avail[day]) avail[day] = []
  const slots = [...avail[day]]
  const slot = getSlotLabel(hour)
  const index = slots.indexOf(slot)
  if (selected && index === -1) slots.push(slot)
  if (!selected && index > -1) slots.splice(index, 1)
  avail[day] = slots
  return avail
}

function toggleCell(day, hour, skipMirror) {
  if (props.readonly) return
  const targetState = !isCellSelected(day, hour)
  let nextAvailability = applyCellState(props.availability, day, hour, targetState)

  if (!skipMirror && mirrorWeekdays.value) {
    const mirroredDays = dayKeys.slice(0, 5).filter((d) => d !== day)
    for (const mirroredDay of mirroredDays) {
      nextAvailability = applyCellState(nextAvailability, mirroredDay, hour, targetState)
    }
  }

  emit('update:availability', nextAvailability)
}

function onCellPointerDown(day, hour, event) {
  if (props.readonly) return
  if (event.pointerType === 'mouse' && event.button !== 0) return
  isDragging.value = true
  dragMode.value = isCellSelected(day, hour) ? 'deselect' : 'select'
  toggleCell(day, hour)
}

function onCellPointerEnter(day, hour) {
  if (!isDragging.value || props.readonly || dragMode.value === null) return
  if (dragMode.value === 'select' && !isCellSelected(day, hour)) toggleCell(day, hour, false)
  if (dragMode.value === 'deselect' && isCellSelected(day, hour)) toggleCell(day, hour, false)
}

function onGridPointerUp() {
  isDragging.value = false
  dragMode.value = null
}

function cellAtPoint(x, y) {
  const element = document.elementFromPoint(x, y)
  const cell = element?.closest?.('[data-cell]')
  if (!cell || !gridRef.value?.contains(cell)) return null
  const key = cell.getAttribute('data-cell')
  const dashIndex = key.lastIndexOf('-')
  return { day: key.slice(0, dashIndex), hour: Number(key.slice(dashIndex + 1)) }
}

function onGridTouchMove(event) {
  if (!isDragging.value || props.readonly) return
  const touch = event.touches?.[0]
  if (!touch) return
  const target = cellAtPoint(touch.clientX, touch.clientY)
  if (!target) return
  onCellPointerEnter(target.day, target.hour)
}

function clearAvailability() {
  if (props.readonly) return
  const cleared = Object.fromEntries(dayKeys.map((day) => [day, []]))
  emit('update:availability', cleared)
}

function focusCell(day, hour) {
  const cell = gridRef.value?.querySelector(`[data-cell="${day}-${hour}"]`)
  cell?.focus()
}

function onCellKeydown(event, day, hour) {
  if (props.readonly) return
  const dayIndex = dayKeys.indexOf(day)
  let nextDay = dayIndex
  let nextHour = hour
  if (event.key === 'ArrowRight') nextDay = Math.min(dayIndex + 1, 6)
  else if (event.key === 'ArrowLeft') nextDay = Math.max(dayIndex - 1, 0)
  else if (event.key === 'ArrowDown') nextHour = Math.min(hour + 1, 23)
  else if (event.key === 'ArrowUp') nextHour = Math.max(hour - 1, 0)
  else if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault()
    toggleCell(day, hour)
    return
  } else return
  event.preventDefault()
  focusCell(dayKeys[nextDay], nextHour)
}
</script>

<template>
  <div class="availability-section">
    <div v-if="!readonly" class="av-header-row">
      <span class="field-label">Dostępne godziny w tygodniu</span>
      <label class="mirror-toggle">
        <input v-model="mirrorWeekdays" type="checkbox" />
        <span class="mirror-label">Lustro (Pn–Pt)</span>
      </label>
    </div>
    <div class="av-grid-wrap">
      <div
        ref="gridRef"
        class="av-grid"
        :class="{ 'av-grid-readonly': readonly }"
        role="grid"
        aria-label="Tygodniowa dostępność"
        @pointerup="onGridPointerUp"
        @pointerleave="onGridPointerUp"
        @pointercancel="onGridPointerUp"
        @touchmove.prevent="onGridTouchMove"
      >
        <div class="av-header-cell av-corner" aria-hidden="true"></div>
        <div
          v-for="day in dayAbbr"
          :key="day"
          class="av-header-cell av-day-header"
          role="columnheader"
        >
          {{ day }}
        </div>
        <template v-for="hour in visibleHours" :key="hour">
          <div class="av-header-cell av-time-header" role="rowheader">
            {{ String(hour).padStart(2, '0') }}:00
          </div>
          <div
            v-for="day in dayKeys"
            :key="`${day}-${hour}`"
            :data-cell="`${day}-${hour}`"
            class="av-cell"
            :class="{ selected: isCellSelected(day, hour) }"
            :tabindex="readonly ? -1 : 0"
            :role="readonly ? undefined : 'checkbox'"
            :aria-checked="readonly ? undefined : isCellSelected(day, hour)"
            :aria-label="`${day}, ${String(hour).padStart(2, '0')}:00`"
            @pointerdown.prevent="onCellPointerDown(day, hour, $event)"
            @pointerenter="onCellPointerEnter(day, hour)"
            @keydown="onCellKeydown($event, day, hour)"
          ></div>
        </template>
      </div>
    </div>
    <div v-if="!readonly" class="av-actions-row">
      <button type="button" class="btn btn-secondary btn-sm" @click="clearAvailability">
        Wyczyść
      </button>
    </div>
  </div>
</template>

<style scoped>
.availability-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 6px;
}

.av-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.field-label {
  font-weight: 600;
  color: var(--text-muted);
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.mirror-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  user-select: none;
  flex-shrink: 0;
  min-height: 32px;
}

.mirror-toggle input {
  width: 18px;
  height: 18px;
  cursor: pointer;
  accent-color: var(--accent);
}

.mirror-label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.av-grid-wrap {
  border: 1px solid var(--border);
  border-radius: var(--radius-xs);
  background: var(--surface-muted);
  overflow: auto;
}

.av-grid {
  display: grid;
  grid-template-columns: 48px repeat(7, minmax(34px, 1fr));
  grid-auto-rows: 28px;
  gap: 2px;
  padding: 4px;
  background: var(--surface-muted);
  user-select: none;
  min-width: 420px;
  touch-action: pan-y;
}

.av-header-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--text-muted);
  background: var(--surface-soft);
  border-radius: 3px;
  padding: 2px;
}

.av-corner {
  background: transparent;
}

.av-day-header {
  font-size: 0.66rem;
  font-weight: 700;
  color: var(--text);
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.av-time-header {
  background: transparent;
}

.av-cell {
  border-radius: 3px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  cursor: pointer;
  transition: background var(--motion-fast) ease;
  min-width: 0;
}

.av-grid-readonly .av-cell {
  cursor: default;
}

.av-cell.selected {
  background: var(--accent);
  border-color: var(--accent);
}

.av-cell:hover {
  background: var(--accent-soft);
  border-color: var(--accent);
}

.av-cell.selected:hover {
  background: var(--primary-hover);
  border-color: var(--primary-hover);
}

.av-cell:focus-visible {
  outline: 2px solid var(--accent-strong);
  outline-offset: 1px;
  box-shadow: var(--focus-ring);
}

.av-actions-row {
  display: flex;
  gap: 8px;
  justify-content: center;
}

@media (max-width: 768px) {
  .av-grid {
    grid-auto-rows: 24px;
  }
}
</style>
