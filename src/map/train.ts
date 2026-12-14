import type { GeoJSONSource, Map as MapboxMap } from 'mapbox-gl'
import { TRAIN_SCREEN_PX } from '@/config'
import type { LngLat } from '@/data/months'
import { ensureModel, modelPaint, modelSlot } from './models'
import { extendedHeadingAt, extendedPointAt, lerp, metersPerPixel, smoothstep } from './routeMath'
import type { Route } from './routeMath'

// El tren del viaje: una cabeza, varios coches y una cola, cada pieza con su PROPIA capa de modelo. Cada una se coloca sobre la
// línea a su distancia y se orienta según el tramo que pisa (como si sus bogies siguieran la vía), así que el tren se dobla en
// las curvas en vez de moverse como un bloque. Mapbox no deja pasar el giro como una propiedad del feature (ver models.ts), de ahí
// una capa por pieza. Las piezas son public/models/train-head.glb y train-car.glb (scripts/build-train-glb.mjs).

export const TRAIN_SOURCE = 'journey-train'
const LAYER_PREFIX = 'journey-train-'

const HEAD_URL = 'models/train-head.glb'
const CAR_URL = 'models/train-car.glb'

/** Coches intermedios entre la cabeza y la cola. */
const CARS = 5

// Medidas de los modelos en sus unidades (las fija scripts/build-train-glb.mjs: hay que cambiarlas a la vez).
/** Del centro de la cabeza a la punta del morro. */
const MODEL_NOSE = 5
/** Entre los centros de dos piezas vecinas: media pieza + fuelle de cada una. */
const MODEL_SPACING = 8.7
/** Los bogies están a esta distancia del centro de la pieza: la orientación sale de la línea entre ellos. */
const MODEL_BOGIE_OFFSET = 2.6

/**
 * Giro que hay que sumar al rumbo para que el morro del modelo (que apunta a +Z en el .glb) mire hacia donde avanza. Calibrado
 * mirando el mapa. La cola es la misma cabeza girada media vuelta.
 */
const HEADING_OFFSET_DEG = 180

type Kind = 'head' | 'car' | 'tail'
const UNITS: readonly Kind[] = ['head', ...Array.from({ length: CARS }, (): Kind => 'car'), 'tail']

/** Largo de todo el tren en unidades de modelo, de la punta de un morro a la del otro. */
const MODEL_LENGTH = (UNITS.length - 1) * MODEL_SPACING + 2 * MODEL_NOSE

/**
 * Desde lejos un tren con sus proporciones reales (25 × 3 m) es un hilo de 2 px, y los coches no se distinguen. Por debajo de
 * BOOST_FULL_ZOOM se ensancha y se alza el tren (el largo no se toca) hasta BOOST_MAX veces, y vuelve a sus proporciones entre
 * ese zoom y BOOST_NONE_ZOOM, que es cuando ya se ve de cerca.
 */
const BOOST_MAX = 3
const BOOST_FULL_ZOOM = 11
const BOOST_NONE_ZOOM = 15

/** Cambios de giro y de escala menores que esto no se envían al mapa (cada cambio de estilo cuesta). */
const ROTATION_EPSILON_DEG = 0.05
const SCALE_EPSILON = 0.002

export interface Train {
  /** Coloca el tren con su morro a `frontMeters` desde el inicio de la línea, visto desde `zoom` (fija el tamaño en pantalla). */
  update(route: Route, frontMeters: number, zoom: number): void
  remove(): void
}

function layerId(index: number): string {
  return `${LAYER_PREFIX}${index}`
}

export function createTrain(map: MapboxMap, start: LngLat): Train {
  const features = UNITS.map((_, unit) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: start },
    properties: { unit },
  }))
  map.addSource(TRAIN_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features } })
  const slot = modelSlot(map)
  UNITS.forEach((kind, unit) => {
    const url = kind === 'car' ? CAR_URL : HEAD_URL
    map.addLayer({
      id: layerId(unit),
      type: 'model',
      ...slot,
      source: TRAIN_SOURCE,
      filter: ['==', ['get', 'unit'], unit],
      layout: { 'model-id': ensureModel(map, url) },
      paint: modelPaint({ url, scale: 1 }),
    })
  })

  const rotations: number[] = UNITS.map(() => NaN)
  let scale = NaN
  let boost = NaN

  return {
    update(route, frontMeters, zoom) {
      const front = extendedPointAt(route, frontMeters)
      // Tamaño en metros de una unidad de modelo: todo el tren mide TRAIN_SCREEN_PX en pantalla, se esté a la distancia que se esté
      const unitM = (TRAIN_SCREEN_PX * metersPerPixel(zoom, front[1])) / MODEL_LENGTH
      const headCentre = frontMeters - MODEL_NOSE * unitM
      const wide = lerp(BOOST_MAX, 1, smoothstep((zoom - BOOST_FULL_ZOOM) / (BOOST_NONE_ZOOM - BOOST_FULL_ZOOM)))

      const collection: GeoJSON.FeatureCollection<GeoJSON.Point> = {
        type: 'FeatureCollection',
        features: UNITS.map((kind, unit) => {
          const centre = headCentre - unit * MODEL_SPACING * unitM
          const heading = extendedHeadingAt(route, centre, MODEL_BOGIE_OFFSET * unitM)
          const rotation = heading + HEADING_OFFSET_DEG + (kind === 'tail' ? 180 : 0)
          if (Number.isNaN(rotations[unit]) || Math.abs(rotation - (rotations[unit] as number)) > ROTATION_EPSILON_DEG) {
            map.setPaintProperty(layerId(unit), 'model-rotation', [0, 0, rotation])
            rotations[unit] = rotation
          }
          return { type: 'Feature', geometry: { type: 'Point', coordinates: extendedPointAt(route, centre) }, properties: { unit } }
        }),
      }
      map.getSource<GeoJSONSource>(TRAIN_SOURCE)?.setData(collection)

      if (Number.isNaN(scale) || Math.abs(unitM / scale - 1) > SCALE_EPSILON || Math.abs(wide - boost) > SCALE_EPSILON) {
        // model-scale = [ancho, largo, alto] del modelo (comprobado en ejecución: el índice 1 es el eje largo del .glb)
        for (let unit = 0; unit < UNITS.length; unit++) map.setPaintProperty(layerId(unit), 'model-scale', [unitM * wide, unitM, unitM * wide])
        scale = unitM
        boost = wide
      }
    },
    remove() {
      for (let unit = UNITS.length - 1; unit >= 0; unit--) if (map.getLayer(layerId(unit))) map.removeLayer(layerId(unit))
      if (map.getSource(TRAIN_SOURCE)) map.removeSource(TRAIN_SOURCE)
    },
  }
}
