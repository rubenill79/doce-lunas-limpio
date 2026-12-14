import mapboxgl from 'mapbox-gl'
import type { GeoJSONSource, Map as MapboxMap, MapMouseEvent, Marker } from 'mapbox-gl'
import type { LngLat } from '@/data/months'

// Lógica del mapa para el editor de posiciones (solo desarrollo): un marcador que se coloca
// tocando el mapa y se puede arrastrar. El panel (EditorPanel.vue) solo decide qué elemento se edita.
// Con una estación, además, un anillo muestra la zona que se puede tocar (su radio).

export interface PlaceEditor {
  /** Elemento que se está colocando (o null para ocultar el marcador). `radius`: zona tocable en metros, solo estaciones. */
  setTarget(coords: LngLat | null, radius?: number | null): void
  /** Cambia el radio del anillo del elemento que se está colocando. */
  setRadius(radius: number | null): void
  destroy(): void
}

const RING_ID = 'editor-radio'
const RING_POINTS = 72

/** Anillo de `radius` metros alrededor de `center`, como línea cerrada. */
function ringFeature(center: LngLat, radius: number): GeoJSON.Feature<GeoJSON.LineString> {
  const [lng, lat] = center
  const mPerDegLat = 110_540
  const mPerDegLng = 111_320 * Math.cos((lat * Math.PI) / 180)
  const coordinates: LngLat[] = []
  for (let i = 0; i <= RING_POINTS; i++) {
    const a = (i / RING_POINTS) * 2 * Math.PI
    coordinates.push([lng + (radius * Math.cos(a)) / mPerDegLng, lat + (radius * Math.sin(a)) / mPerDegLat])
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } }
}

function createMarkerElement(): HTMLElement {
  const el = document.createElement('div')
  // Estilos en línea: es una pieza de desarrollo, no merece su propia hoja de estilos
  Object.assign(el.style, {
    width: '26px',
    height: '26px',
    borderRadius: '50%',
    border: '3px solid #fff',
    background: 'rgb(255 90 120 / 0.55)',
    boxShadow: '0 0 0 2px rgb(11 16 32 / 0.8), 0 0 14px rgb(255 90 120 / 0.9)',
    cursor: 'grab',
  })
  return el
}

/** `onMove` se llama al tocar el mapa y mientras se arrastra el marcador. */
export function createPlaceEditor(map: MapboxMap, onMove: (coords: LngLat) => void): PlaceEditor {
  let marker: Marker | null = null
  let hasTarget = false
  let center: LngLat | null = null
  let radius: number | null = null

  /** Dibuja (o quita) el anillo. Si el estilo aún no ha cargado no hace nada: se redibuja en el siguiente cambio. */
  const drawRing = (): void => {
    try {
      const data = center && radius !== null ? ringFeature(center, radius) : { type: 'FeatureCollection' as const, features: [] }
      const source = map.getSource<GeoJSONSource>(RING_ID)
      if (source) {
        source.setData(data)
        return
      }
      if (!center || radius === null) return
      map.addSource(RING_ID, { type: 'geojson', data })
      map.addLayer({
        id: RING_ID,
        type: 'line',
        source: RING_ID,
        // Encima de todo (en `middle` los edificios se pintan después y lo tapan a trozos)
        ...(map.getSlots().includes('top') ? { slot: 'top' } : {}),
        // Sobre el terreno (no pegado a él) para que los edificios que lo tapan lo dejen ver con opacidad
        layout: { 'line-elevation-reference': 'ground', 'line-z-offset': 3 },
        paint: { 'line-color': '#ff5a78', 'line-width': 3, 'line-emissive-strength': 1, 'line-occlusion-opacity': 0.7 },
      })
    } catch {
      // Estilo sin cargar todavía
    }
  }

  const emit = (lngLat: { lng: number; lat: number }): void => {
    center = [lngLat.lng, lngLat.lat]
    drawRing()
    onMove(center)
  }

  const onClick = (e: MapMouseEvent): void => {
    if (!hasTarget) return
    marker?.setLngLat(e.lngLat)
    emit(e.lngLat)
  }
  map.on('click', onClick)

  return {
    setRadius(value) {
      radius = value
      drawRing()
    },
    setTarget(coords, ringRadius = null) {
      hasTarget = coords !== null
      center = coords
      radius = coords ? ringRadius : null
      drawRing()
      if (!coords) {
        marker?.remove()
        marker = null
        return
      }
      if (!marker) {
        marker = new mapboxgl.Marker({ element: createMarkerElement(), draggable: true })
        marker.on('drag', () => marker && emit(marker.getLngLat()))
        marker.setLngLat(coords).addTo(map)
      } else {
        marker.setLngLat(coords)
      }
    },
    destroy() {
      map.off('click', onClick)
      marker?.remove()
      marker = null
      try {
        if (map.getLayer(RING_ID)) map.removeLayer(RING_ID)
        if (map.getSource(RING_ID)) map.removeSource(RING_ID)
      } catch {
        // El mapa ya se ha destruido
      }
    },
  }
}
