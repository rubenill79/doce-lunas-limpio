import { STATION_CLICK_RADIUS_M } from '@/config'
import type { LngLat } from './months'
import madridSevilla from './routes/madrid-sevilla.json'

/** Una estación: al tocar su edificio en el mapa (sin modelo propio) aparece la opción de viajar. */
export interface StationEntry {
  /** Identificador estable (también es la clave en places.json) */
  id: string
  name: string
  /** Punto sobre el edificio de la estación */
  coords: LngLat
  /** Metros alrededor de `coords` que cuentan como tocar la estación */
  radius: number
}

// PLACEHOLDER: coordenadas aproximadas; se ajustan con el editor del mapa (?editar).
export const STATIONS: StationEntry[] = [
  {
    id: 'madrid-atocha',
    name: 'Madrid-Puerta de Atocha',
    coords: [-3.6892, 40.4065],
    radius: STATION_CLICK_RADIUS_M,
  },
  {
    id: 'sevilla-santa-justa',
    name: 'Sevilla-Santa Justa',
    coords: [-5.9753, 37.3922],
    radius: STATION_CLICK_RADIUS_M,
  },
]

/** Un trayecto en tren entre dos estaciones. Sirve en los dos sentidos: la vuelta recorre la línea al revés. */
export interface JourneyEntry {
  id: string
  /** [salida de la ida, llegada de la ida] */
  stations: [string, string]
  /** Recuerdo que, al desbloquearse, activa el viaje (y hace visibles sus estaciones) */
  monthId: number
  /** Trazado de la vía, de la primera estación a la segunda */
  route: LngLat[]
}

export const JOURNEYS: JourneyEntry[] = [
  {
    id: 'madrid-sevilla',
    stations: ['madrid-atocha', 'sevilla-santa-justa'],
    // El recuerdo 10 es el de Sevilla (ver data/months.ts)
    monthId: 10,
    // Vía real de OpenStreetMap (© colaboradores de OpenStreetMap, ODbL). Ver scripts/build-route.mjs
    route: madridSevilla.geometry.coordinates as LngLat[],
  },
]
