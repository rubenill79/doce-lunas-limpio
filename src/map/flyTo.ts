import type { Map as MapboxMap, PaddingOptions } from 'mapbox-gl'
import {
  FAR_KM,
  MAP_BEARING,
  MAP_CENTER,
  MAP_PITCH,
  MAP_ZOOM,
  MONTH_FOCUS_PITCH,
  MONTH_FOCUS_REF_SCALE,
  MONTH_FOCUS_ZOOM,
  OVERVIEW_PITCH,
  SHEET_PEEK_RATIO,
} from '@/config'
import type { LngLat, MonthEntry } from '@/data/months'
import { distance, flightSeconds } from './routeMath'

// Vuelos de cámara cinemáticos. `flyTo` de Mapbox ya hace el arco (se aleja, avanza y vuelve a
// acercarse); aquí solo se fijan los destinos, la velocidad y el hueco que tapan los paneles.

const NO_PADDING: PaddingOptions = { top: 0, bottom: 0, left: 0, right: 0 }

/** Tolerancia (m) para dar un vuelo por llegado: si el usuario arrastra el mapa a medias, no se abre nada. */
const ARRIVAL_TOLERANCE_M = 30

/** 'arrived' = la cámara llegó adonde iba; 'interrupted' = algo la detuvo antes (otro vuelo, un gesto). */
export type FlightResult = 'arrived' | 'interrupted'

interface Camera {
  center: LngLat
  zoom: number
  pitch: number
  bearing: number
  padding: PaddingOptions
}

interface FlightOptions {
  /** Velocidad del vuelo (1.2 es el valor por defecto de Mapbox). */
  speed?: number
  /** Duración máxima en ms: los vuelos largos no se alargan indefinidamente. */
  maxDuration?: number
}

const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Curvatura del arco del vuelo (se aleja y vuelve a acercarse); 1.6 es más pronunciada que el valor por defecto de Mapbox. */
const FLIGHT_CURVE = 1.6

function fly(map: MapboxMap, camera: Camera, { speed = 0.9, maxDuration = 6500 }: FlightOptions = {}): Promise<FlightResult> {
  if (prefersReducedMotion()) {
    map.jumpTo(camera)
    return Promise.resolve('arrived')
  }
  // El `maxDuration` de Mapbox NO recorta: si el vuelo calculado dura más, lo convierte en un salto instantáneo que acaba
  // con otro zoom (pasaba al ir de un recuerdo a otro lejano con la cámara pegada al suelo: ~10 s a velocidad 0.9).
  // Por eso la velocidad sube lo justo para que el vuelo quepa en `maxDuration`, y el tope de Mapbox queda holgado, solo de red de seguridad.
  const container = map.getContainer()
  const natural = flightSeconds(
    { center: map.getCenter().toArray() as LngLat, zoom: map.getZoom() },
    camera,
    Math.max(container.clientWidth, container.clientHeight),
    FLIGHT_CURVE,
  )
  const flightSpeed = Math.max(speed, (natural * 1000) / maxDuration)
  return new Promise((resolve) => {
    // Un vuelo nuevo para al anterior y este dispara su `moveend`; por eso se escucha DESPUÉS de
    // llamar a flyTo, así solo cuenta el fin del vuelo propio.
    map.flyTo({ ...camera, curve: FLIGHT_CURVE, speed: flightSpeed, maxDuration: maxDuration * 2, essential: true })
    let settled = false
    const finish = (): void => {
      if (settled) return
      settled = true
      map.off('moveend', finish)
      clearTimeout(timer)
      const here = map.getCenter().toArray() as LngLat
      resolve(distance(here, camera.center) < ARRIVAL_TOLERANCE_M ? 'arrived' : 'interrupted')
    }
    // Red de seguridad: si por lo que sea no llega `moveend`, no se deja esperando para siempre
    const timer = setTimeout(finish, maxDuration * 2 + 2000)
    map.on('moveend', finish)
  })
}

/** Alto (px) que tapa la hoja inferior cuando está abierta a media altura. */
function sheetPadding(map: MapboxMap): PaddingOptions {
  return { ...NO_PADDING, bottom: Math.round(map.getContainer().clientHeight * SHEET_PEEK_RATIO) }
}

/**
 * Zoom con el que un modelo de esta escala ocupa un tamaño parecido en pantalla: cada vez que la
 * escala se duplica, el zoom baja un nivel (el doble de metros por píxel).
 */
function focusZoomFor(scale: number): number {
  return MONTH_FOCUS_ZOOM - Math.log2(scale / MONTH_FOCUS_REF_SCALE)
}

/** Rumbo de la cámara en un recuerdo: el fijado a mano, o de cara al frente del modelo (`facing`), o el estándar. */
function bearingFor({ camera, model }: Pick<MonthEntry, 'camera' | 'model'>): number {
  if (camera?.bearing !== undefined) return camera.bearing
  // El frente de un modelo mira a +Z; con el giro 0 apunta al sur, así que para verlo de frente la cámara mira al rumbo del giro
  if (camera?.facing !== undefined) return (model.rotation?.[2] ?? 0) + camera.facing
  return MAP_BEARING
}

/** Vuela al mes con el modelo centrado en la parte del mapa que deja libre la hoja inferior. */
export function flyToMonth(map: MapboxMap, month: Pick<MonthEntry, 'coords' | 'camera' | 'model'>): Promise<FlightResult> {
  return fly(map, {
    center: month.coords,
    zoom: month.camera?.zoom ?? focusZoomFor(month.model.scale),
    pitch: month.camera?.pitch ?? MONTH_FOCUS_PITCH,
    bearing: bearingFor(month),
    padding: sheetPadding(map),
  })
}

/** Vuela a un punto con la vista estándar (la de la estación, por ejemplo). */
export function flyToPoint(map: MapboxMap, coords: LngLat): Promise<FlightResult> {
  return fly(map, { center: coords, zoom: MAP_ZOOM, pitch: MAP_PITCH, bearing: MAP_BEARING, padding: NO_PADDING })
}

/** ¿Está el punto lejos del centro del mapa? Los hitos lejanos se alcanzan en tren y no entran en la vista general. */
export function isFar(coords: LngLat): boolean {
  return distance(MAP_CENTER, coords) > FAR_KM * 1000
}

/** Encuadre de la vista general: centro y zoom que abarcan todos los puntos cercanos (los lejanos se dejan fuera). */
function overviewCamera(map: MapboxMap, points: LngLat[]): { center: LngLat; zoom: number } {
  const near = points.filter((p) => !isFar(p))
  const lngs = near.map(([lng]) => lng)
  const lats = near.map(([, lat]) => lat)
  const container = map.getContainer()
  // Arriba y abajo se deja sitio para la barra de recuerdos y para los botones del móvil.
  // El encuadre se calcula SIN inclinación: la inclinación se aplica solo al mover la cámara; al
  // inclinar, el centro sigue siendo el de la caja y el ancho encuadrado se mantiene.
  const camera = near.length
    ? map.cameraForBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        {
          padding: { top: 80, bottom: Math.round(container.clientHeight * 0.2), left: 48, right: 48 },
          bearing: MAP_BEARING,
          maxZoom: 13,
        },
      )
    : null
  const center = asLngLat(camera?.center) ?? MAP_CENTER
  const zoom = camera?.zoom ?? 10
  return { center, zoom }
}

/** Vuela a la vista general: desde arriba, con todos los puntos cercanos a la vista. */
export function flyToOverview(map: MapboxMap, points: LngLat[]): Promise<FlightResult> {
  const { center, zoom } = overviewCamera(map, points)
  return fly(map, { center, zoom, pitch: OVERVIEW_PITCH, bearing: MAP_BEARING, padding: NO_PADDING }, { speed: 0.8 })
}

/** Coloca la cámara en la vista general al instante. Se usa al arrancar, antes del primer fotograma, para que no se vea otro encuadre. */
export function jumpToOverview(map: MapboxMap, points: LngLat[]): void {
  const { center, zoom } = overviewCamera(map, points)
  map.jumpTo({ center, zoom, pitch: OVERVIEW_PITCH, bearing: MAP_BEARING, padding: NO_PADDING })
}

/** `cameraForBounds` devuelve el centro como LngLatLike; se normaliza a [lng, lat]. */
function asLngLat(value: unknown): LngLat | null {
  if (Array.isArray(value)) return [Number(value[0]), Number(value[1])]
  if (value && typeof value === 'object' && 'lng' in value && 'lat' in value) {
    const { lng, lat } = value as { lng: number; lat: number }
    return [lng, lat]
  }
  return null
}

/** Al cerrar la hoja, el mapa recupera el centro de la pantalla (suave, sin mover el punto). */
export function releasePadding(map: MapboxMap): void {
  const { top, bottom, left, right } = map.getPadding()
  if ((top ?? 0) + (bottom ?? 0) + (left ?? 0) + (right ?? 0) === 0) return
  map.easeTo({ padding: NO_PADDING, duration: 600, essential: true })
}
