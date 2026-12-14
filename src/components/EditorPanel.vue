<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { mapRef } from '@/map/mapInstance'
import { createPlaceEditor } from '@/map/editor'
import type { PlaceEditor } from '@/map/editor'
import { usePlacesStore } from '@/stores/places'
import type { PlaceKind, PlaceOverride } from '@/data/places'
import type { LngLat, ModelSpec } from '@/data/months'

// Editor de posiciones (solo desarrollo, se abre con ?editar). Elige un elemento, toca el mapa o
// arrastra el marcador, y ajusta tamaño, giro y altura. Se guarda solo en src/data/places.json.

interface Item {
  ref: string
  kind: PlaceKind
  id: string
  label: string
  coords: LngLat
  /** Los recuerdos llevan modelo; las estaciones no (su edificio es el del mapa) */
  model?: ModelSpec
  /** Solo estaciones: zona tocable en metros */
  radius?: number
}

const places = usePlacesStore()
const open = ref(true)
const selectedRef = ref('')

const items = computed<Item[]>(() => [
  ...places.months.map((m) => ({
    ref: `months:${m.id}`,
    kind: 'months' as const,
    id: String(m.id),
    label: `Recuerdo ${m.id} · ${m.title}`,
    coords: m.coords,
    model: m.model,
  })),
  ...places.stations.map((s) => ({
    ref: `stations:${s.id}`,
    kind: 'stations' as const,
    id: s.id,
    label: s.name,
    coords: s.coords,
    radius: s.radius,
  })),
])
const months = computed(() => items.value.filter((i) => i.kind === 'months'))
const stations = computed(() => items.value.filter((i) => i.kind === 'stations'))
const selected = computed(() => items.value.find((i) => i.ref === selectedRef.value) ?? null)

const rotationZ = computed(() => selected.value?.model?.rotation?.[2] ?? 0)
const elevation = computed(() => selected.value?.model?.elevation ?? 0)

function patch(p: PlaceOverride): void {
  const item = selected.value
  if (item) places.set(item.kind, item.id, p)
}

function toNumber(event: Event): number {
  return Number((event.target as HTMLInputElement).value)
}

// El marcador y los clics del mapa viven en src/map/editor.ts
let editor: PlaceEditor | null = null
watch(
  mapRef,
  (map) => {
    editor?.destroy()
    editor = map
      ? createPlaceEditor(map, (coords) => {
          const item = selected.value
          if (item) places.set(item.kind, item.id, { coords })
        })
      : null
    editor?.setTarget(selected.value?.coords ?? null, selected.value?.radius ?? null)
  },
  { immediate: true },
)

// Al elegir otro elemento: marcador en su sitio y la cámara hacia él
watch(selectedRef, () => {
  const item = selected.value
  editor?.setTarget(item?.coords ?? null, item?.radius ?? null)
  const map = mapRef.value
  if (item && map) map.flyTo({ center: item.coords, zoom: Math.max(map.getZoom(), 15), duration: 1800 })
})

watch(
  () => selected.value?.radius,
  (radius) => editor?.setRadius(radius ?? null),
)

onUnmounted(() => {
  editor?.destroy()
  editor = null
})

const statusText = computed(() => {
  switch (places.saveState) {
    case 'pending':
      return 'Cambios sin guardar…'
    case 'saving':
      return 'Guardando…'
    case 'saved':
      return 'Guardado en src/data/places.json'
    case 'error':
      return `Error al guardar: ${places.saveError}`
    default:
      return 'Sin cambios'
  }
})
</script>

<template>
  <aside class="editor" data-testid="editor">
    <header>
      <strong>Editor de sitios</strong>
      <button type="button" class="toggle" @click="open = !open">{{ open ? '–' : '+' }}</button>
    </header>

    <div v-if="open" class="body">
      <select v-model="selectedRef" data-testid="editor-select">
        <option value="" disabled>Elige qué colocar…</option>
        <optgroup label="Recuerdos">
          <option v-for="i in months" :key="i.ref" :value="i.ref">{{ i.label }}</option>
        </optgroup>
        <optgroup label="Estaciones">
          <option v-for="i in stations" :key="i.ref" :value="i.ref">{{ i.label }}</option>
        </optgroup>
      </select>

      <template v-if="selected">
        <p class="hint">Toca el mapa o arrastra el marcador para colocarlo.</p>
        <p class="coords" data-testid="editor-coords">{{ selected.coords[0].toFixed(5) }}, {{ selected.coords[1].toFixed(5) }}</p>

        <template v-if="selected.model">
          <label>
            Tamaño ×{{ selected.model.scale }}
            <input type="range" min="5" max="600" step="1" :value="selected.model.scale" @input="patch({ scale: toNumber($event) })" />
          </label>
          <label>
            Giro {{ rotationZ }}°
            <input type="range" min="0" max="360" step="1" :value="rotationZ" @input="patch({ rotationZ: toNumber($event) })" />
          </label>
          <label>
            Altura {{ elevation }} m
            <input type="range" min="0" max="200" step="1" :value="elevation" @input="patch({ elevation: toNumber($event) })" />
          </label>
        </template>
        <template v-else-if="selected.radius !== undefined">
          <p class="hint">Sin modelo: se toca el edificio de la estación. El círculo rosa es la zona que abre el aviso del viaje.</p>
          <label>
            Radio del toque {{ selected.radius }} m
            <input type="range" min="20" max="500" step="5" :value="selected.radius" data-testid="editor-radius" @input="patch({ radius: toNumber($event) })" />
          </label>
        </template>
      </template>
      <p v-else class="hint">Primero elige un recuerdo o una estación.</p>

      <p class="status" :class="places.saveState" data-testid="editor-status">{{ statusText }}</p>
    </div>
  </aside>
</template>

<style scoped>
.editor {
  position: fixed;
  top: max(0.75rem, env(safe-area-inset-top));
  left: 0.75rem;
  z-index: 10;
  width: min(19rem, calc(100vw - 1.5rem));
  padding: 0.7rem 0.8rem;
  border-radius: 12px;
  background: rgb(11 16 32 / 0.9);
  backdrop-filter: blur(8px);
  font-size: 0.85rem;
  box-shadow: 0 4px 24px rgb(0 0 0 / 0.4);
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.toggle {
  width: 1.8rem;
  height: 1.8rem;
  border: 0;
  border-radius: 6px;
  background: rgb(255 255 255 / 0.12);
  color: inherit;
  font-size: 1.1rem;
  line-height: 1;
}

.body {
  display: grid;
  gap: 0.55rem;
  margin-top: 0.6rem;
}

select,
input[type='range'] {
  width: 100%;
}

select {
  padding: 0.45rem;
  border-radius: 6px;
  border: 1px solid rgb(255 255 255 / 0.2);
  background: rgb(255 255 255 / 0.08);
  color: inherit;
}

select option,
select optgroup {
  color: #111;
}

label {
  display: grid;
  gap: 0.2rem;
}

p {
  margin: 0;
}

.hint {
  opacity: 0.7;
}

.coords {
  font-variant-numeric: tabular-nums;
  opacity: 0.9;
}

.status {
  font-size: 0.78rem;
  opacity: 0.75;
}

.status.saved {
  color: #7ee0a1;
  opacity: 1;
}

.status.error {
  color: #ff8c8c;
  opacity: 1;
}
</style>
