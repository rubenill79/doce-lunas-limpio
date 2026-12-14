import { computed, reactive, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { EDITOR_PARAM } from '@/config'
import { MONTHS } from '@/data/months'
import type { LngLat } from '@/data/months'
import { STATIONS } from '@/data/journeys'
import { INITIAL_PLACES, applyPlace, applyStation } from '@/data/places'
import type { PlaceKind, PlaceOverride, PlacesFile } from '@/data/places'

/** Endpoint del plugin de Vite (solo existe con `npm run dev`). */
const SAVE_URL = '/__places'
const SAVE_DELAY_MS = 600

export type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

export const usePlacesStore = defineStore('places', () => {
  // Copia de trabajo: el editor la modifica y el mapa reacciona
  const overrides = reactive<PlacesFile>(structuredClone(INITIAL_PLACES))

  /** Editor activo (`?editar`). En el build de producción es siempre falso. */
  const editing = ref(import.meta.env.DEV && new URLSearchParams(window.location.search).has(EDITOR_PARAM))

  const months = computed(() => MONTHS.map((m) => applyPlace(m, overrides.months[m.id])))
  const stations = computed(() => STATIONS.map((s) => applyStation(s, overrides.stations[s.id])))
  /** Coordenadas de todos los hitos y estaciones (lo que encuadra la vista general). */
  const allPoints = computed<LngLat[]>(() => [...months.value.map((m) => m.coords), ...stations.value.map((s) => s.coords)])

  const saveState = ref<SaveState>('idle')
  const saveError = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined

  function set(kind: PlaceKind, id: string | number, patch: PlaceOverride): void {
    const key = String(id)
    overrides[kind][key] = { ...overrides[kind][key], ...patch }
  }

  async function save(): Promise<void> {
    if (!import.meta.env.DEV) return // el endpoint de guardado solo existe con `npm run dev`
    saveState.value = 'saving'
    try {
      const res = await fetch(SAVE_URL, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(overrides),
      })
      if (!res.ok) throw new Error((await res.text()) || `HTTP ${res.status}`)
      saveState.value = 'saved'
      saveError.value = ''
    } catch (e) {
      saveState.value = 'error'
      saveError.value = e instanceof Error ? e.message : String(e)
    }
  }

  // Guardado automático con espera: se agrupan los cambios seguidos (p. ej. al arrastrar un marcador)
  if (import.meta.env.DEV) {
    watch(
      overrides,
      () => {
        if (!editing.value) return
        saveState.value = 'pending'
        clearTimeout(timer)
        timer = setTimeout(() => void save(), SAVE_DELAY_MS)
      },
      { deep: true },
    )
  }

  return { overrides, editing, months, stations, allPoints, saveState, saveError, set, save }
})
