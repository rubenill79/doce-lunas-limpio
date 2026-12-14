import type { Map as MapboxMap } from 'mapbox-gl'

// Gestos del mapa que se bloquean mientras la cámara se mueve sola (viaje en tren, recorrido de un recuerdo).

const INTERACTION_HANDLERS = [
  'scrollZoom',
  'boxZoom',
  'dragRotate',
  'dragPan',
  'keyboard',
  'doubleClickZoom',
  'touchZoomRotate',
  'touchPitch',
] as const

/** Desactiva los gestos y devuelve una función que deja cada uno como estaba. */
export function lockInteraction(map: MapboxMap): () => void {
  const wasEnabled = INTERACTION_HANDLERS.filter((name) => map[name].isEnabled())
  for (const name of wasEnabled) map[name].disable()
  return () => {
    for (const name of wasEnabled) map[name].enable()
  }
}
