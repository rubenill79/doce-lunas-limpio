import type { GeoJSONSource, Map as MapboxMap, ModelLayerSpecification, Point, PointLike } from 'mapbox-gl'
import type { LngLat, ModelSpec } from '@/data/months'

// Modelos 3D sobre el mapa con la capa `model` nativa (mapbox-gl >= 3.x).
//
// Cada elemento (mes, estación) tiene su PROPIA capa `model` con valores literales de escala,
// giro y altura, sobre una fuente GeoJSON compartida por grupo y filtrada por `key`. Se hace así
// porque:
//  - Mapbox convierte en texto las propiedades de tipo array de un GeoJSON, así que
//    `['get', 'scale']` no se puede evaluar bien por feature (lo comprobé en ejecución).
//  - Con GeoJSON, `model-opacity` no admite expresiones por feature, pero sí por capa: el aspecto
//    de bloqueado/desbloqueado y las transiciones se podrán controlar capa a capa.
//  - El editor y el viaje en tren cambian propiedades con `setPaintProperty`.
// Tampoco hay animaciones glTF: todo movimiento se hace cambiando propiedades.

export interface PlacedModel {
  /** Identificador único dentro del grupo */
  key: string
  coords: LngLat
  model: ModelSpec
}

export interface ModelGroup {
  sourceId: string
  layerPrefix: string
}

export function layerIdOf(group: ModelGroup, key: string): string {
  return `${group.layerPrefix}${key}`
}

/** Clave con la que se registra cada .glb en el estilo (un mismo .glb se carga una sola vez). */
function modelKey(url: string): string {
  return `model:${url}`
}

/** Los .glb viven en `public/`; Mapbox los pide desde un worker, así que mejor URL absoluta. */
function absoluteUrl(url: string): string {
  return new URL(`${import.meta.env.BASE_URL}${url}`, window.location.href).href
}

function toCollection(items: PlacedModel[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: items.map((i, index) => ({
      type: 'Feature',
      // Mapbox localiza el modelo tocado por el `id` del feature: sin él el clic nunca acierta
      // (comprobado en ejecución). Numérico y único dentro de cada fuente.
      id: index + 1,
      geometry: { type: 'Point', coordinates: i.coords },
      properties: { key: i.key, id: index + 1 },
    })),
  }
}

/** Propiedades de pintado de un modelo. Rotación en grados; traslación en metros. */
export function modelPaint(m: ModelSpec): NonNullable<ModelLayerSpecification['paint']> {
  return {
    'model-scale': [m.scale, m.scale, m.scale],
    'model-rotation': m.rotation ?? [0, 0, 0],
    // [este, norte, altura]: la altura se suma al terreno porque `model-elevation-reference`
    // es "ground" por defecto
    'model-translation': [0, 0, m.elevation ?? 0],
    // Que el modelo no quede plano con la luz del estilo
    'model-emissive-strength': 0.4,
  }
}

/**
 * Slot donde van los modelos. En los estilos Standard hay que ponerlos en `middle` para que
 * reciban su luz y sus sombras y queden bajo etiquetas y marcadores; los estilos clásicos no
 * tienen slots y no necesitan nada. Devuelve un objeto para esparcirlo en la capa: Mapbox
 * rechaza `slot: undefined`, la clave no debe existir.
 */
export function modelSlot(map: MapboxMap): { slot?: string } {
  return map.getSlots().includes('middle') ? { slot: 'middle' } : {}
}

/** Registra un .glb en el estilo (una sola vez) y devuelve el id para `model-id`. */
export function ensureModel(map: MapboxMap, url: string): string {
  const key = modelKey(url)
  if (!map.hasModel(key)) map.addModel(key, absoluteUrl(url))
  return key
}

/** Registra los .glb y crea la fuente y una capa por elemento. Llamar tras `style.load`. */
export function addPlacedModels(map: MapboxMap, group: ModelGroup, items: PlacedModel[]): string[] {
  for (const { model } of items) ensureModel(map, model.url)

  map.addSource(group.sourceId, { type: 'geojson', data: toCollection(items) })

  const slot = modelSlot(map)
  return items.map((item) => {
    const id = layerIdOf(group, item.key)
    map.addLayer({
      id,
      type: 'model',
      ...slot,
      source: group.sourceId,
      filter: ['==', ['get', 'key'], item.key],
      layout: { 'model-id': modelKey(item.model.url) },
      paint: modelPaint(item.model),
    })
    return id
  })
}

/** Aplica al mapa nuevas posiciones/escalas (las del editor). El .glb de cada elemento no cambia. */
export function updatePlacedModels(map: MapboxMap, group: ModelGroup, items: PlacedModel[]): void {
  map.getSource<GeoJSONSource>(group.sourceId)?.setData(toCollection(items))
  for (const item of items) {
    const id = layerIdOf(group, item.key)
    if (!map.getLayer(id)) continue
    setModelPaint(map, id, item.model)
  }
}

/** Aplica escala, giro y altura a una capa de modelo ya creada. */
export function setModelPaint(map: MapboxMap, layerId: string, m: ModelSpec): void {
  const paint = modelPaint(m)
  map.setPaintProperty(layerId, 'model-scale', paint['model-scale'])
  map.setPaintProperty(layerId, 'model-rotation', paint['model-rotation'])
  map.setPaintProperty(layerId, 'model-translation', paint['model-translation'])
}

export interface ModelTarget {
  layerIds: string[]
  onSelect: (key: string) => void
}

/** Tolerancia al tocar (px CSS): un dedo no acierta con precisión sobre un modelo pequeño. */
const TOUCH_TOLERANCE_PX = 12

/** Clic/tap en un modelo (el de más arriba) y cursor de mano al pasar por encima. */
export function bindModelClicks(map: MapboxMap, targets: ModelTarget[]): void {
  const hit = (point: Point, tolerance: number): { target: ModelTarget; key: string } | null => {
    // Con tolerancia 0 hay que consultar el punto tal cual: una caja de tamaño cero es unas 500
    // veces más lenta con terreno (~27 ms por consulta, medido), y esto corre en cada mousemove.
    const area: PointLike | [PointLike, PointLike] =
      tolerance > 0
        ? [
            [point.x - tolerance, point.y - tolerance],
            [point.x + tolerance, point.y + tolerance],
          ]
        : point
    for (const target of targets) {
      const feature = map.queryRenderedFeatures(area, { layers: target.layerIds })[0]
      const key: unknown = feature?.properties?.key
      if (typeof key === 'string') return { target, key }
    }
    return null
  }

  map.on('click', (e) => {
    const found = hit(e.point, TOUCH_TOLERANCE_PX)
    if (found) found.target.onSelect(found.key)
  })
  // El cursor de mano es solo de ratón: ahí no hace falta tolerancia
  map.on('mousemove', (e) => {
    map.getCanvas().style.cursor = hit(e.point, 0) ? 'pointer' : ''
  })
}
