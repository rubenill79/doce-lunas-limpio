import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { TourStop } from '@/data/months'
import { flyToMonth } from '@/map/flyTo'
import { mapRef } from '@/map/mapInstance'
import { playTour } from '@/map/tour'
import type { TourHandle } from '@/map/tour'
import { usePlacesStore } from '@/stores/places'

/**
 * Recorrido en cámara de un recuerdo (`tour` en data/months.ts): arranca solo al abrirlo (la navegación lo lanza con un retraso), se puede
 * saltar y repetir desde la hoja, y al acabar la cámara vuelve al modelo. Cerrar el recuerdo o ir a otro lo corta sin mover más la cámara.
 */
export const useTourStore = defineStore('tour', () => {
  const places = usePlacesStore()

  const status = ref<'idle' | 'playing'>('idle')
  const stops = ref<TourStop[]>([])
  /** Parada en la que está la cámara */
  const index = ref(0)
  /** Cuenta los recorridos que han acabado (o se han saltado) con la cámara de vuelta en el modelo: los fuegos del final lo vigilan. */
  const ended = ref(0)
  let handle: TourHandle | null = null
  /** Cada llamada nueva (o cortar) invalida a las anteriores: una espera a medias no arranca nada al acabar. */
  let latest = 0

  const total = computed(() => stops.value.length)
  const current = computed(() => (status.value === 'playing' ? stops.value[index.value] ?? null : null))

  /** Hace el recorrido del recuerdo `id` tras `delayMs`; al acabar o al saltarlo, la cámara vuelve a su modelo. */
  async function start(id: number, delayMs = 0): Promise<void> {
    const map = mapRef.value
    const month = places.months.find((m) => m.id === id)
    if (!map || !month?.tour?.length || status.value === 'playing') return

    const mine = ++latest
    if (delayMs) {
      await new Promise((resolve) => setTimeout(resolve, delayMs))
      if (mine !== latest) return
    }

    stops.value = month.tour
    index.value = 0
    status.value = 'playing'
    handle = playTour(map, month.tour, { onStop: (i) => (index.value = i) })
    await handle.finished
    if (mine !== latest) return // se cortó (cerrar el recuerdo, ir a otro): no se mueve más la cámara
    handle = null
    status.value = 'idle'
    await flyToMonth(map, month)
    if (mine === latest) ended.value++
  }

  /** Salta lo que queda: la cámara vuelve ya al modelo del recuerdo. */
  function skip(): void {
    handle?.cancel()
  }

  /** Corta el recorrido (y cualquier espera pendiente) sin devolver la cámara a ningún sitio. */
  function stop(): void {
    latest++
    handle?.cancel()
    handle = null
    status.value = 'idle'
  }

  return { status, stops, index, total, current, ended, start, skip, stop }
})
