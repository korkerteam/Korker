<script setup>
import { computed } from 'vue'

/**
 * The only icon primitive in the app. Every glyph is a Material Symbol so
 * optical size, weight, fill and colour stay consistent across themes.
 */
const props = defineProps({
  name: {
    type: String,
    required: true,
  },
  size: {
    type: [Number, String],
    default: 20,
  },
  fill: {
    type: [Boolean, Number],
    default: false,
  },
  weight: {
    type: [Number, String],
    default: 500,
  },
  color: {
    type: String,
    default: 'currentColor',
  },
  label: {
    type: String,
    default: null,
  },
})

const glyphSize = computed(() => {
  if (typeof props.size === 'number') return `${props.size}px`
  return /^\d+$/.test(props.size) ? `${props.size}px` : props.size
})

const variationSettings = computed(
  () =>
    `'FILL' ${props.fill ? 1 : 0}, 'wght' ${props.weight}, 'GRAD' 0, 'opsz' ${parseInt(glyphSize.value, 10) || 24}`,
)
</script>

<template>
  <span
    class="material-symbols-rounded app-icon"
    :class="{ 'app-icon--decorative': !label }"
    :style="{ fontSize: glyphSize, color, fontVariationSettings: variationSettings }"
    :aria-hidden="label ? undefined : 'true'"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :data-icon="name"
    >{{ name }}</span
  >
</template>

<style scoped>
.app-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  line-height: 1;
  user-select: none;
}
</style>
