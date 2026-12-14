import placesJson from './places.json'
import type { LngLat, ModelSpec } from './months'

// Posiciones ajustadas con el editor del mapa (`npm run dev` y abrir con ?editar).
// Es lo único que escribe el editor: sobrescribe los valores por defecto de months.ts y journeys.ts.

/** Ajustes de colocación de un hito o una estación. Lo que falte se toma del dato original. */
export interface PlaceOverride {
  coords?: LngLat
  /** Giro alrededor de la vertical, en grados */
  rotationZ?: number
  scale?: number
  /** Metros sobre el terreno */
  elevation?: number
  /** Solo estaciones: metros alrededor de `coords` que cuentan como tocar su edificio */
  radius?: number
}

export interface PlacesFile {
  /** Por id del recuerdo ("1".."12") */
  months: Record<string, PlaceOverride>
  /** Por id de estación */
  stations: Record<string, PlaceOverride>
}

export type PlaceKind = keyof PlacesFile

// TypeScript infiere `number[]` para las coordenadas del JSON, no la tupla `[lng, lat]`, y no deja
// convertirlo directamente. El formato lo garantiza quien lo escribe: el editor valida cada
// entrada (vite-plugins/places.ts) antes de guardar.
export const INITIAL_PLACES = placesJson as unknown as PlacesFile

/** Algo que se coloca en el mapa con un modelo 3D. */
export interface Placed {
  coords: LngLat
  model: ModelSpec
}

/** Una estación solo se coloca con su punto y el radio que se puede tocar: no lleva modelo (el edificio es el del mapa). */
export function applyStation<T extends { coords: LngLat; radius: number }>(entry: T, place: PlaceOverride | undefined): T {
  if (!place) return entry
  return { ...entry, coords: place.coords ?? entry.coords, radius: place.radius ?? entry.radius }
}

/** Devuelve `entry` con los ajustes de `place` aplicados (sin modificar el original). */
export function applyPlace<T extends Placed>(entry: T, place: PlaceOverride | undefined): T {
  if (!place) return entry
  const [rx = 0, ry = 0] = entry.model.rotation ?? []
  return {
    ...entry,
    coords: place.coords ?? entry.coords,
    model: {
      ...entry.model,
      scale: place.scale ?? entry.model.scale,
      elevation: place.elevation ?? entry.model.elevation,
      rotation: place.rotationZ === undefined ? entry.model.rotation : [rx, ry, place.rotationZ],
    },
  }
}
