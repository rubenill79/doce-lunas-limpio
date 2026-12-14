import type { Map as MapboxMap } from 'mapbox-gl'
import { TOUR_DWELL_MS, TOUR_FLY_MAX_MS, TOUR_FLY_MIN_MS, TOUR_ORBIT_DEG, TOUR_PITCH, TOUR_ZOOM } from '@/config'
import type { LngLat, TourStop } from '@/data/months'
import { lockInteraction } from './interaction'
import { distance } from './routeMath'

// Recorrido en cámara por los sitios de un recuerdo (p. ej. lo más turístico de Sevilla) mientras se lee su texto. Para cada parada la cámara
// vuela hasta el sitio y se queda girando despacio alrededor de él; al acabar la última se resuelve `finished` (quien lo llama devuelve la
// cámara al modelo). Se conserva el hueco (padding) que tapa la hoja inferior, así que el sitio queda en la parte libre del mapa.

export interface TourOptions {
  /** Se llama al empezar cada parada, con su posición en la lista. */
  onStop?: (index: number) => void
}

export interface TourHandle {
  /** Corta el recorrido allí donde esté la cámara (botón «Saltar»). */
  cancel(): void
  finished: Promise<'done' | 'cancelled'>
}

const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Cuánto dura el vuelo hasta una parada: lo mínimo para saltos cortos, y más (hasta un tope) cuanto más lejos. */
const flightMs = (meters: number): number => Math.min(TOUR_FLY_MAX_MS, TOUR_FLY_MIN_MS + meters * 0.8)

/** Lanza un movimiento de la cámara y espera a que acabe (o, por si no llega el aviso, a `ms` más un margen). */
function moveAndWait(map: MapboxMap, run: () => void, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const done = (): void => {
      map.off('moveend', done)
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(done, ms + 2000)
    // Un movimiento nuevo para al anterior y este dispara su `moveend`: se escucha DESPUÉS de lanzar el propio, igual que en flyTo.ts
    run()
    map.on('moveend', done)
  })
}

export function playTour(map: MapboxMap, stops: TourStop[], options: TourOptions = {}): TourHandle {
  const unlock = lockInteraction(map)
  const reduced = prefersReducedMotion()
  let cancelled = false
  const wakers = new Set<() => void>()
  let settle: (result: 'done' | 'cancelled') => void = () => {}
  const finished = new Promise<'done' | 'cancelled'>((resolve) => {
    settle = resolve
  })

  /** Pausa que se interrumpe al cancelar. */
  const pause = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      const wake = (): void => {
        clearTimeout(timer)
        wakers.delete(wake)
        resolve()
      }
      const timer = setTimeout(wake, ms)
      wakers.add(wake)
    })

  async function run(): Promise<void> {
    try {
      for (const [index, stop] of stops.entries()) {
        if (cancelled) break
        options.onStop?.(index)
        const camera = {
          center: stop.coords,
          zoom: stop.zoom ?? TOUR_ZOOM,
          pitch: stop.pitch ?? TOUR_PITCH,
          bearing: stop.bearing ?? 0,
          padding: map.getPadding(),
        }
        if (reduced) {
          // Sin movimiento: se salta de un sitio a otro y se deja un rato en cada uno
          map.jumpTo(camera)
          await pause(TOUR_DWELL_MS)
          continue
        }
        const hop = flightMs(distance(map.getCenter().toArray() as LngLat, stop.coords))
        await moveAndWait(map, () => map.flyTo({ ...camera, duration: hop, curve: 1.4, essential: true }), hop)
        if (cancelled) break
        await moveAndWait(
          map,
          () => map.easeTo({ bearing: camera.bearing + TOUR_ORBIT_DEG, zoom: camera.zoom + 0.25, duration: TOUR_DWELL_MS, easing: (t) => t, essential: true }),
          TOUR_DWELL_MS,
        )
      }
    } finally {
      unlock()
      settle(cancelled ? 'cancelled' : 'done')
    }
  }
  void run()

  return {
    cancel: () => {
      if (cancelled) return
      cancelled = true
      map.stop()
      for (const wake of [...wakers]) wake()
    },
    finished,
  }
}
