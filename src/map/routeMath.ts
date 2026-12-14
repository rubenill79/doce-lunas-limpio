import type { LngLat } from '@/data/months'

// Matemática del recorrido en tren: distancias, posición y rumbo a lo largo de una línea, y las
// curvas de suavizado de la cámara. Sin dependencias del mapa, para poder probarlo aislado.

const EARTH_RADIUS_M = 6_371_008.8
const rad = (d: number): number => (d * Math.PI) / 180
const deg = (r: number): number => (r * 180) / Math.PI

/** Distancia en metros entre dos puntos [lng, lat] (haversine). */
export function distance(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1])
  const dLng = rad(b[0] - a[0])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h))
}

/** Rumbo inicial de `a` hacia `b`, en grados desde el norte y en sentido horario (0..360). */
export function bearing(a: LngLat, b: LngLat): number {
  const dLng = rad(b[0] - a[0])
  const y = Math.sin(dLng) * Math.cos(rad(b[1]))
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(dLng)
  return (deg(Math.atan2(y, x)) + 360) % 360
}

/** Una línea con sus distancias acumuladas, lista para pedir posiciones por metros recorridos. */
export interface Route {
  coords: LngLat[]
  /** cum[i] = metros desde el inicio hasta coords[i] */
  cum: number[]
  total: number
}

export function buildRoute(coords: LngLat[]): Route {
  if (coords.length < 2) throw new Error('Una ruta necesita al menos dos puntos')
  const cum = [0]
  for (let i = 1; i < coords.length; i++) {
    cum.push((cum[i - 1] ?? 0) + distance(coords[i - 1] as LngLat, coords[i] as LngLat))
  }
  return { coords, cum, total: cum[cum.length - 1] ?? 0 }
}

/** La misma línea recorrida al revés (para el viaje de vuelta). */
export function reverseRoute(route: Route): Route {
  return buildRoute([...route.coords].reverse())
}

/** Posición tras recorrer `meters` desde el inicio (se limita a los extremos). */
export function pointAt(route: Route, meters: number): LngLat {
  const d = Math.min(Math.max(meters, 0), route.total)
  // Búsqueda binaria del tramo que contiene d
  let lo = 0
  let hi = route.cum.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if ((route.cum[mid] ?? 0) <= d) lo = mid
    else hi = mid
  }
  const a = route.coords[lo] as LngLat
  const b = route.coords[hi] as LngLat
  const span = (route.cum[hi] ?? 0) - (route.cum[lo] ?? 0)
  const t = span > 0 ? (d - (route.cum[lo] ?? 0)) / span : 0
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

/**
 * Rumbo del tren en `meters`, medido entre el punto de `windowM` metros antes y el de `windowM`
 * después. Mirar a ambos lados evita los bandazos de la cámara en las curvas y en los puntos sueltos.
 */
export function headingAt(route: Route, meters: number, windowM: number): number {
  const a = pointAt(route, meters - windowM)
  const b = pointAt(route, meters + windowM)
  return bearing(a, b)
}

/** Punto al que se llega saliendo de `from` con el rumbo `bearingDeg` (grados) y recorriendo `meters` (círculo máximo). */
export function destination(from: LngLat, bearingDeg: number, meters: number): LngLat {
  const angular = meters / EARTH_RADIUS_M
  const brg = rad(bearingDeg)
  const lat1 = rad(from[1])
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(brg))
  const lng2 = rad(from[0]) + Math.atan2(Math.sin(brg) * Math.sin(angular) * Math.cos(lat1), Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2))
  return [((deg(lng2) + 540) % 360) - 180, deg(lat2)]
}

/**
 * Como `pointAt`, pero fuera de la línea (antes del inicio o después del final) la prolonga en recta con el rumbo del primer o
 * del último tramo. Sirve para colocar un tren largo: al salir, sus coches quedan detrás de la estación, donde no hay línea.
 */
export function extendedPointAt(route: Route, meters: number): LngLat {
  const last = route.coords.length - 1
  if (meters < 0) {
    const first = route.coords[0] as LngLat
    return destination(first, bearing(route.coords[1] as LngLat, first), -meters)
  }
  if (meters > route.total) {
    const end = route.coords[last] as LngLat
    return destination(end, bearing(route.coords[last - 1] as LngLat, end), meters - route.total)
  }
  return pointAt(route, meters)
}

/** Rumbo en `meters` medido entre los puntos de `halfSpanM` antes y después (con la línea prolongada en los extremos). */
export function extendedHeadingAt(route: Route, meters: number, halfSpanM: number): number {
  return bearing(extendedPointAt(route, meters - halfSpanM), extendedPointAt(route, meters + halfSpanM))
}

/** Interpola entre dos ángulos (grados) por el camino más corto. */
export function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((((b - a) % 360) + 540) % 360) - 180
  return (a + diff * t + 360) % 360
}

const clamp01 = (t: number): number => Math.min(Math.max(t, 0), 1)

/** Aceleración y frenada suaves: la velocidad máxima es solo ~1,57 veces la media. */
export function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp01(t)) - 1) / 2
}

/** 0 -> 1 con arranque y llegada suaves (para zoom e inclinación de la cámara). */
export function smoothstep(t: number): number {
  const x = clamp01(t)
  return x * x * (3 - 2 * x)
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** Metros por píxel CSS en un zoom de Mapbox GL (teselas de 512 px) y una latitud. */
export function metersPerPixel(zoom: number, latDeg: number): number {
  return (78_271.517 * Math.cos(rad(latDeg))) / 2 ** zoom
}

/** Posición [x, y] de un punto en el plano de Mercator, en vueltas al mundo (0..1). */
function mercator([lng, lat]: LngLat): [number, number] {
  return [(lng + 180) / 360, 0.5 - Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2)) / (2 * Math.PI)]
}

/** Punto de vista de la cámara: a dónde mira y con qué zoom. */
export interface View {
  center: LngLat
  zoom: number
}

/**
 * Segundos que tardaría `Map#flyTo` de Mapbox con velocidad 1 entre dos vistas, con la curva `curve` (el arco de van Wijk y
 * Nuij, 2003; es el mismo cálculo que hace Mapbox) y una pantalla de `viewportPx` px de lado mayor. Hace falta porque
 * el `maxDuration` de Mapbox no recorta los vuelos largos: los convierte en un salto instantáneo y con otro zoom.
 */
export function flightSeconds(from: View, to: View, viewportPx: number, curve: number): number {
  const w0 = viewportPx
  const w1 = w0 / 2 ** (to.zoom - from.zoom)
  const [ax, ay] = mercator(from.center)
  const [bx, by] = mercator(to.center)
  // Distancia entre los centros en píxeles al zoom de partida (el mundo mide 512 · 2^zoom px)
  const u1 = Math.hypot(bx - ax, by - ay) * 512 * 2 ** from.zoom
  const rho2 = curve * curve
  const r = (end: boolean): number => {
    const b = (w1 * w1 - w0 * w0 + (end ? -1 : 1) * rho2 * rho2 * u1 * u1) / (2 * (end ? w1 : w0) * rho2 * u1)
    return Math.log(Math.sqrt(b * b + 1) - b)
  }
  const s = (r(true) - r(false)) / curve
  // Sin desplazamiento no hay arco: solo cambia el zoom
  return u1 > 1e-6 && Number.isFinite(s) ? s : Math.abs(Math.log(w1 / w0)) / curve
}
