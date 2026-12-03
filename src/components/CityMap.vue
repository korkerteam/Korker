<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import AppIcon from '@/components/AppIcon.vue'

const props = defineProps({
  cities: { type: Array, default: () => [] },
  filterQuery: { type: String, default: '' },
})

const emit = defineEmits(['city-select'])

const mapContainer = ref(null)
let map = null
let markerLayer = null
let resizeObserver = null

const filteredCities = computed(() => {
  const query = (props.filterQuery || '').trim()
  if (query.length < 3) {
    return props.cities.filter((city) => city.Type === 'city')
  }
  const lower = query.toLowerCase()
  return props.cities.filter((city) => city.Name.toLowerCase().includes(lower)).slice(0, 200)
})

function markerColors() {
  const styles = getComputedStyle(document.documentElement)
  return {
    accent: styles.getPropertyValue('--accent').trim() || '#4668b8',
    selected: styles.getPropertyValue('--warning').trim() || '#8a5a00',
    border: styles.getPropertyValue('--surface-strong').trim() || '#ffffff',
  }
}

function initMap() {
  if (map || !mapContainer.value) return

  map = L.map(mapContainer.value, {
    attributionControl: false,
    keyboard: true,
  }).setView([52.0, 19.5], 7)

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
  }).addTo(map)

  L.control
    .attribution({ prefix: '<a href="https://leafletjs.com/">Leaflet</a>' })
    .addAttribution(
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    )
    .addTo(map)

  markerLayer = L.layerGroup().addTo(map)
  map.on('click', clearSelection)
}

let selectedMarker = null

function resetMarkerStyle(marker) {
  if (!marker) return
  const colors = markerColors()
  marker.setStyle({
    radius: 6,
    fillColor: colors.accent,
    color: colors.border,
    weight: 2,
    fillOpacity: 0.85,
  })
}

function clearSelection() {
  if (selectedMarker) {
    resetMarkerStyle(selectedMarker)
    selectedMarker = null
  }
}

function parseCoordinate(value, limit) {
  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed) || Math.abs(parsed) > limit) return null
  return parsed
}

function addMarker(city) {
  let lat = parseCoordinate(city.Latitude, 90)
  let lng = parseCoordinate(city.Longitude, 180)

  // Some records store longitude first — swap when it is the only valid reading.
  if (lat === null || lng === null) {
    const swappedLat = parseCoordinate(city.Longitude, 90)
    const swappedLng = parseCoordinate(city.Latitude, 180)
    if (swappedLat === null || swappedLng === null) return null
    lat = swappedLat
    lng = swappedLng
  }

  const colors = markerColors()
  const marker = L.circleMarker([lat, lng], {
    radius: 6,
    fillColor: colors.accent,
    color: colors.border,
    weight: 2,
    opacity: 1,
    fillOpacity: 0.85,
  }).addTo(markerLayer)

  marker.bindTooltip(city.Name, { direction: 'top' })
  marker.on('click', () => handleMarkerClick(city, marker))
  return marker
}

function updateMarkers() {
  if (!markerLayer || !map) return
  markerLayer.clearLayers()
  selectedMarker = null

  const bounds = []
  for (const city of filteredCities.value) {
    const marker = addMarker(city)
    if (marker) {
      const latlng = marker.getLatLng()
      bounds.push([latlng.lat, latlng.lng])
    }
  }

  if (bounds.length > 1) {
    map.fitBounds(bounds, { padding: [30, 30], maxZoom: 10 })
  } else if (bounds.length === 1) {
    map.setView(bounds[0], 10)
  }
}

function handleMarkerClick(city, marker) {
  if (selectedMarker === marker) {
    clearSelection()
    return
  }
  clearSelection()
  const colors = markerColors()
  marker.setStyle({
    radius: 9,
    fillColor: colors.selected,
    color: colors.border,
    weight: 3,
    fillOpacity: 1,
  })
  selectedMarker = marker
  emit('city-select', city)
}

watch(
  [() => props.cities, () => props.filterQuery],
  () => {
    if (map) updateMarkers()
  },
  { deep: true },
)

onMounted(() => {
  initMap()
  if (mapContainer.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => map?.invalidateSize())
    resizeObserver.observe(mapContainer.value)
  }
  window.setTimeout(() => {
    map?.invalidateSize()
    updateMarkers()
  }, 200)
})

onUnmounted(() => {
  resizeObserver?.disconnect()
  if (map) {
    map.remove()
    map = null
  }
})
</script>

<template>
  <div class="city-map-shell">
    <div
      ref="mapContainer"
      class="city-map"
      role="application"
      aria-label="Mapa miast — kliknij pinezkę, aby wybrać miasto"
    ></div>
    <p class="map-hint">
      <AppIcon name="location_on" :size="16" />
      Kliknij pinezkę na mapie albo wybierz miasto z listy poniżej.
    </p>
    <ul class="map-city-list" aria-label="Dostępne miasta na mapie">
      <li v-for="city in filteredCities.slice(0, 30)" :key="city.Id">
        <button type="button" @click="emit('city-select', city)">{{ city.Name }}</button>
      </li>
      <li v-if="!filteredCities.length" class="map-empty">
        <AppIcon name="location_off" :size="18" />
        Brak miast do wyświetlenia
      </li>
    </ul>
  </div>
</template>

<style scoped>
.city-map-shell {
  width: 100%;
}

.city-map {
  width: 100%;
  height: 280px;
  border-radius: var(--radius-xs);
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--surface-muted);
}

.map-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 6px 0 4px;
  font-size: 0.78rem;
  color: var(--text-muted);
}

.map-city-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 90px;
  overflow-y: auto;
}

.map-city-list button {
  min-height: 32px;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-strong);
  color: var(--text);
  font-size: 0.78rem;
  cursor: pointer;
}

.map-city-list button:hover {
  background: var(--surface-hover);
  border-color: var(--accent);
}

.map-empty {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.8rem;
  color: var(--text-muted);
}
</style>

<style>
:root[data-theme='dark'] .city-map .leaflet-tile-pane {
  filter: invert(0.9) hue-rotate(180deg);
}

:root[data-theme='dark'] .city-map .leaflet-control-attribution {
  background: rgba(0, 0, 0, 0.7) !important;
  color: #e2e8f0 !important;
}

:root[data-theme='dark'] .city-map .leaflet-control-attribution a {
  color: #a8c7fa !important;
}

:root[data-theme='dark'] .city-map .leaflet-container {
  background: var(--surface-muted);
}
</style>
