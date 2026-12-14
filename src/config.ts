/** Fecha base de ejemplo para los hitos de demostración (ISO, hora local). */
export const START_DATE = '2026-11-01'

/** [lng, lat] inicial del mapa (zona de ejemplo en Alcobendas / norte de Madrid). */
export const MAP_CENTER: [number, number] = [-3.6332, 40.5475]
export const MAP_ZOOM = 15.5
export const MAP_PITCH = 65
export const MAP_BEARING = -20

export const MAP_MIN_ZOOM = 4
export const MAP_MAX_ZOOM = 22
export const MAP_MAX_PITCH = 80

export const TERRAIN_EXAGGERATION = 1.3
export const TERRAIN_DEM_MAX_ZOOM = 9

export const CITY_BUILDINGS_TILES = 'data/ciudad/{z}/{x}/{y}.pbf'
export const CITY_BUILDINGS_MAX_ZOOM = 14
export const CITY_BUILDINGS_BOUNDS: Record<string, [number, number, number, number]> = {
  madrid: [-4.042968, 40.178874, -3.339845, 40.713955],
  sevilla: [-6.152343, 37.160318, -5.800782, 37.579412],
}
export const BUILDINGS_MIN_ZOOM = 10
export const BUILDINGS_RISE_ZOOMS = 0.6
export const BUILDINGS_HANDOFF_ZOOM = 15.4

export const JOURNEY_DURATION_S = 45
export const JOURNEY_ZOOM = 9.2
export const JOURNEY_PITCH = 50
export const TRAIN_SCREEN_PX = 220

export const TOUR_START_DELAY_MS = 5500
export const TOUR_FLY_MIN_MS = 3500
export const TOUR_FLY_MAX_MS = 7000
export const TOUR_DWELL_MS = 4500
export const TOUR_ORBIT_DEG = 30
export const TOUR_ZOOM = 17.2
export const TOUR_PITCH = 60

export const MONTH_FOCUS_ZOOM = 16.9
export const MONTH_FOCUS_REF_SCALE = 60
export const MONTH_FOCUS_PITCH = 62
export const SHEET_PEEK_RATIO = 0.46

export const STATION_CLICK_RADIUS_M = 180
export const STATION_CLICK_MIN_ZOOM = 14
export const STATION_TOUCH_RADIUS_PX = 22

export const FAR_KM = 100

export const OVERVIEW_PITCH = 45
export const HALO_MAX_ZOOM = 21.7
export const HALO_EDITING_MAX_ZOOM = 14
export const HALO_FLOAT_MARGIN_M = 2

/** Query param que activa el modo preview (desbloquea los 12 hitos de ejemplo). */
export const PREVIEW_PARAM = 'recuerdo'

/** Query param del editor de posiciones (solo disponible en desarrollo). */
export const EDITOR_PARAM = 'editar'

/** Query param temporal para alternar estilos de mapa en desarrollo. */
export const STYLE_PARAM = 'estilo'

export function unlockDate(id: number): string {
  const [y, m, d] = START_DATE.split('-').map(Number) as [number, number, number]
  const date = new Date(Date.UTC(y, m - 1, d + id - 1))
  return date.toISOString().slice(0, 10)
}

export function todayISO(now: Date = new Date()): string {
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${mm}-${dd}`
}
