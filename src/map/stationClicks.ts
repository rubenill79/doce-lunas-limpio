import type { Map as MapboxMap } from 'mapbox-gl'
import { STATION_CLICK_MIN_ZOOM, STATION_TOUCH_RADIUS_PX } from '@/config'
import type { LngLat } from '@/data/months'
import { distance } from '@/map/routeMath'

// Una estación no lleva modelo propio: el edificio es el del mapa. Pero el vestíbulo de Atocha ni
// siquiera es un edificio consultable en Standard (`buildings` no devuelve nada bajo su punto; sí
// su icono), así que no se acierta con un polígono sino por cercanía: un toque a menos de `radius`
// metros del punto de la estación (el que se coloca con el editor) cuenta como tocar el edificio.

export interface ClickableStation {
  id: string
  coords: LngLat
  /** Metros alrededor de `coords` que cuentan como tocar la estación */
  radius: number
}

/** Metros que mide un píxel CSS a esta latitud y zoom (teselas de 512 px). */
export function metersPerPixel(lat: number, zoom: number): number {
  return (78271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom
}

/**
 * Estación tocada en `point` (la más cercana de las que lo abarcan). Con poco zoom no se puede
 * tocar ninguna: desde lejos no se distingue el edificio y un toque cualquiera en la ciudad abriría
 * la tarjeta. Y la zona nunca baja de lo que un dedo acierta en pantalla (`STATION_TOUCH_RADIUS_PX`).
 */
export function stationAt(map: MapboxMap, stations: ClickableStation[], point: LngLat): ClickableStation | null {
  const zoom = map.getZoom()
  if (zoom < STATION_CLICK_MIN_ZOOM) return null
  const touch = STATION_TOUCH_RADIUS_PX * metersPerPixel(point[1], zoom)
  let best: ClickableStation | null = null
  let bestDistance = Infinity
  for (const station of stations) {
    const d = distance(point, station.coords)
    if (d <= Math.max(station.radius, touch) && d < bestDistance) {
      best = station
      bestDistance = d
    }
  }
  return best
}

/**
 * Toque en el edificio de una estación y cursor de mano al pasar por encima. `stations` se consulta en cada
 * evento (cambia con el calendario y con el editor). Registrar DESPUÉS de `bindModelClicks`: éste
 * apaga el cursor en cada movimiento y aquí solo se enciende.
 */
export function bindStationClicks(map: MapboxMap, stations: () => ClickableStation[], onSelect: (id: string) => void): void {
  const at = (e: { lngLat: { lng: number; lat: number } }): ClickableStation | null =>
    stationAt(map, stations(), [e.lngLat.lng, e.lngLat.lat])

  map.on('click', (e) => {
    const station = at(e)
    if (station) onSelect(station.id)
  })
  map.on('mousemove', (e) => {
    if (at(e)) map.getCanvas().style.cursor = 'pointer'
  })
}
