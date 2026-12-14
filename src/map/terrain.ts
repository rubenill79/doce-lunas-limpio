import type { Map as MapboxMap } from 'mapbox-gl'
import { TERRAIN_DEM_MAX_ZOOM, TERRAIN_EXAGGERATION } from '@/config'

const DEM_SOURCE_ID = 'mapbox-dem'
const SKY_LAYER_ID = 'sky'

/** Terreno 3D real (DEM de Mapbox) + capa de cielo/atmósfera. Llamar tras `style.load`. */
export function enableTerrain(map: MapboxMap): void {
  // style.load se repite si se cambia de estilo: no duplicar fuentes/capas
  if (!map.getSource(DEM_SOURCE_ID)) {
    map.addSource(DEM_SOURCE_ID, {
      type: 'raster-dem',
      url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
      tileSize: 512,
      maxzoom: TERRAIN_DEM_MAX_ZOOM,
    })
  }
  map.setTerrain({ source: DEM_SOURCE_ID, exaggeration: TERRAIN_EXAGGERATION })

  // Los estilos Standard (los únicos con slots) traen su propia niebla y atmósfera: un cielo
  // propio encima la taparía
  if (map.getSlots().length === 0 && !map.getLayer(SKY_LAYER_ID)) {
    map.addLayer({
      id: SKY_LAYER_ID,
      type: 'sky',
      paint: {
        'sky-type': 'atmosphere',
        // [azimut, altura] del sol en grados
        'sky-atmosphere-sun': [0, 90],
        'sky-atmosphere-sun-intensity': 15,
      },
    })
  }
}
