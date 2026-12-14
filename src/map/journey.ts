import type { ExpressionSpecification, Map as MapboxMap } from 'mapbox-gl'
import { JOURNEY_DURATION_S, JOURNEY_PITCH, JOURNEY_ZOOM, MAP_PITCH, MAP_ZOOM } from '@/config'
import type { LngLat } from '@/data/months'
import { lockInteraction } from './interaction'
import { easeInOutSine, headingAt, lerp, lerpAngle, pointAt, smoothstep } from './routeMath'
import type { Route } from './routeMath'
import { createTrain } from './train'

// Viaje en tren: la cámara sigue a un tren (map/train.ts: cabeza, coches y cola) por la vía en una vista aérea. Empieza cerca de
// la estación de salida, se aleja hasta ver el trayecto, recorre la línea (que se va dibujando) y vuelve
// a acercarse a la estación de llegada. Todo va por tiempo, no por fotogramas, así que dura lo mismo
// en un móvil lento.

const ROUTE_SOURCE = 'journey-route'
const LAYER_BASE = 'journey-route-base'
const LAYER_TRAIL = 'journey-route-trail'

/** Fracción del tiempo que se dedica a alejarse al empezar y a acercarse al llegar. */
const PHASE = 0.14
/** Se mira a esta distancia por delante y por detrás para calcular el rumbo (suaviza las curvas). */
const HEADING_WINDOW_M = 5000
/** Constante de tiempo del suavizado del rumbo de la cámara (segundos). */
const BEARING_TAU_S = 0.8

export interface JourneyOptions {
  /** Duración total en segundos (por defecto, JOURNEY_DURATION_S). */
  duration?: number
  /** Progreso 0..1, una vez por fotograma. */
  onProgress?: (progress: number) => void
}

export interface JourneyHandle {
  /** Salta al final del viaje (botón «Saltar»). */
  cancel(): void
  finished: Promise<'done' | 'cancelled'>
}

const clamp01 = (t: number): number => Math.min(Math.max(t, 0), 1)

function addJourneyLayers(map: MapboxMap, route: Route): void {
  map.addSource(ROUTE_SOURCE, {
    type: 'geojson',
    // lineMetrics es necesario para poder recortar la línea con `line-trim-offset`
    lineMetrics: true,
    data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: route.coords } },
  })
  const width: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 6, 2, 11, 4, 16, 7]
  // Línea completa, tenue: se ve adónde se va
  map.addLayer({
    id: LAYER_BASE,
    type: 'line',
    source: ROUTE_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#ffffff', 'line-opacity': 0.4, 'line-width': width },
  })
  // Tramo ya recorrido, brillante. Se recorta lo que queda por delante: [progreso, 1] es transparente
  map.addLayer({
    id: LAYER_TRAIL,
    type: 'line',
    source: ROUTE_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#ffd36b', 'line-width': width, 'line-trim-offset': [0, 1] },
  })
}

function removeJourneyLayers(map: MapboxMap): void {
  for (const id of [LAYER_TRAIL, LAYER_BASE]) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource(ROUTE_SOURCE)) map.removeSource(ROUTE_SOURCE)
}

/**
 * Reproduce el viaje a lo largo de `route`. Devuelve un asa para saltarlo y una promesa que se
 * resuelve cuando termina (la cámara queda en la estación de llegada y todo vuelve a como estaba).
 */
export function playJourney(map: MapboxMap, route: Route, options: JourneyOptions = {}): JourneyHandle {
  const durationMs = (options.duration ?? JOURNEY_DURATION_S) * 1000
  const unlock = lockInteraction(map)
  addJourneyLayers(map, route)
  const train = createTrain(map, route.coords[0] as LngLat)

  const startCenter = map.getCenter().toArray() as LngLat
  const startZoom = map.getZoom()
  const startPitch = map.getPitch()
  let bearing = map.getBearing()

  let rafId = 0
  let lastNow = performance.now()
  const startedAt = lastNow
  let settled = false
  let settle: (result: 'done' | 'cancelled') => void = () => {}
  const finished = new Promise<'done' | 'cancelled'>((resolve) => {
    settle = resolve
  })

  function render(t: number, dtSeconds: number): void {
    const meters = easeInOutSine(t) * route.total
    const position = pointAt(route, meters)
    const heading = headingAt(route, meters, HEADING_WINDOW_M)

    // Alejarse al empezar (0..PHASE) y acercarse al llegar (1-PHASE..1)
    const out = smoothstep(t / PHASE)
    const back = smoothstep((t - (1 - PHASE)) / PHASE)
    const zoom = lerp(lerp(startZoom, JOURNEY_ZOOM, out), MAP_ZOOM, back)
    const pitch = lerp(lerp(startPitch, JOURNEY_PITCH, out), MAP_PITCH, back)
    // El centro pasa de donde estaba la cámara a seguir al tren, sin salto
    const followed: LngLat = [lerp(startCenter[0], position[0], out), lerp(startCenter[1], position[1], out)]
    const center: LngLat = back > 0 ? position : followed

    // Suavizado exponencial del rumbo, independiente de los fotogramas por segundo
    bearing = lerpAngle(bearing, heading, 1 - Math.exp(-dtSeconds / BEARING_TAU_S))

    map.jumpTo({ center, zoom, pitch, bearing })

    // Tramo recorrido: se oculta lo que queda por delante
    map.setPaintProperty(LAYER_TRAIL, 'line-trim-offset', [meters / route.total, 1])

    // El tren mide siempre TRAIN_SCREEN_PX en pantalla: la escala sigue al zoom
    train.update(route, meters, zoom)

    options.onProgress?.(t)
  }

  function end(result: 'done' | 'cancelled'): void {
    if (settled) return
    settled = true
    cancelAnimationFrame(rafId)
    // Pase lo que pase, la cámara acaba en la estación de llegada
    const arrival = route.coords[route.coords.length - 1] as LngLat
    map.jumpTo({ center: arrival, zoom: MAP_ZOOM, pitch: MAP_PITCH, bearing })
    train.remove()
    removeJourneyLayers(map)
    unlock()
    options.onProgress?.(1)
    settle(result)
  }

  const frame = (now: number): void => {
    const dt = Math.min((now - lastNow) / 1000, 0.25)
    lastNow = now
    const t = clamp01((now - startedAt) / durationMs)
    render(t, dt)
    if (t >= 1) end('done')
    else rafId = requestAnimationFrame(frame)
  }
  rafId = requestAnimationFrame(frame)

  return { cancel: () => end('cancelled'), finished }
}
