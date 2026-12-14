import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { FAR_KM } from '@/config'
import { JOURNEYS } from '@/data/journeys'
import type { JourneyEntry, StationEntry } from '@/data/journeys'
import type { LngLat } from '@/data/months'
import { playJourney } from '@/map/journey'
import type { JourneyHandle, JourneyOptions } from '@/map/journey'
import { mapRef } from '@/map/mapInstance'
import { buildRoute, distance, reverseRoute } from '@/map/routeMath'
import { useCalendarStore } from '@/stores/calendar'
import { usePlacesStore } from '@/stores/places'

/** Un viaje que se puede hacer desde la estación abierta. */
export interface JourneyOption {
  journey: JourneyEntry
  to: StationEntry
  /** false = la vuelta (la línea se recorre al revés) */
  isOutbound: boolean
}

export const useJourneyStore = defineStore('journey', () => {
  const calendar = useCalendarStore()
  const places = usePlacesStore()

  /** Estación cuyo objeto se ha pulsado (muestra la opción de viajar). */
  const activeStationId = ref<string | null>(null)
  const status = ref<'idle' | 'travelling'>('idle')
  const progress = ref(0)
  let handle: JourneyHandle | null = null

  const isAvailable = (journey: JourneyEntry): boolean => calendar.isUnlocked(journey.monthId)

  /** Estaciones que se ven en el mapa: las de viajes ya desbloqueados (con el mes que los activa). */
  const visibleStationIds = computed(
    () => new Set(JOURNEYS.filter(isAvailable).flatMap((journey) => journey.stations)),
  )

  const stationById = (id: string): StationEntry | undefined => places.stations.find((s) => s.id === id)
  const activeStation = computed(() => (activeStationId.value ? stationById(activeStationId.value) ?? null : null))

  /** Viajes disponibles desde la estación abierta, ida o vuelta. */
  const options = computed<JourneyOption[]>(() => {
    const here = activeStationId.value
    if (!here) return []
    return JOURNEYS.filter(isAvailable).flatMap((journey) => {
      const [first, second] = journey.stations
      const isOutbound = here === first
      if (!isOutbound && here !== second) return []
      const to = stationById(isOutbound ? second : first)
      return to ? [{ journey, to, isOutbound }] : []
    })
  })

  /**
   * Si el destino está «al otro lado» de un viaje disponible respecto a la cámara, devuelve la
   * estación de este lado: hay que ir a ella y tomar el tren en vez de cruzar el mapa volando.
   */
  function stationToReach(target: LngLat, from: LngLat): StationEntry | null {
    if (distance(from, target) < FAR_KM * 1000) return null
    for (const journey of JOURNEYS.filter(isAvailable)) {
      const first = stationById(journey.stations[0])
      const second = stationById(journey.stations[1])
      if (!first || !second) continue
      const [here, there] = distance(from, first.coords) <= distance(from, second.coords) ? [first, second] : [second, first]
      if (distance(target, there.coords) < distance(target, here.coords)) return here
    }
    return null
  }

  function openStation(id: string): void {
    if (status.value === 'travelling') return
    activeStationId.value = id
  }

  function closeStation(): void {
    activeStationId.value = null
  }

  /** Viaja desde la estación abierta; al llegar, abre la de destino (donde estará la vuelta). */
  async function start(option: JourneyOption, journeyOptions: JourneyOptions = {}): Promise<void> {
    const map = mapRef.value
    if (!map || status.value === 'travelling') return

    const route = buildRoute(option.journey.route)
    status.value = 'travelling'
    activeStationId.value = null
    progress.value = 0
    handle = playJourney(map, option.isOutbound ? route : reverseRoute(route), {
      ...journeyOptions,
      onProgress: (p) => {
        progress.value = p
        journeyOptions.onProgress?.(p)
      },
    })
    await handle.finished
    handle = null
    status.value = 'idle'
    activeStationId.value = option.to.id
  }

  function skip(): void {
    handle?.cancel()
  }

  return {
    activeStationId,
    activeStation,
    status,
    progress,
    visibleStationIds,
    options,
    stationToReach,
    openStation,
    closeStation,
    start,
    skip,
  }
})
