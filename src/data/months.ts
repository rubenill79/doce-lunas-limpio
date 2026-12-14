import { MAP_CENTER, unlockDate } from '@/config'

/** [lng, lat] */
export type LngLat = [number, number]

/** Cómo se coloca un .glb en el mapa. */
export interface ModelSpec {
  /** Ruta al .glb, relativa a `public/` */
  url: string
  /** Factor uniforme sobre el tamaño del .glb (1 unidad = 1 metro) */
  scale: number
  /** Euler [x, y, z] en grados */
  rotation?: [number, number, number]
  /** Metros sobre el terreno */
  elevation?: number
}

/** Una parada del recorrido en cámara de un hito. */
export interface TourStop {
  name: string
  coords: LngLat
  zoom?: number
  pitch?: number
  bearing?: number
}

/** Un elemento del calendario interactivo de demostración. */
export interface MonthEntry {
  id: number
  title: string
  date: string
  coords: LngLat
  text: string
  photos: string[]
  model: ModelSpec
  camera?: { zoom?: number; pitch?: number; bearing?: number; facing?: number }
  tour?: TourStop[]
  poem?: { title: string; lines: string }
}

export const LOCKED_TEXT = {
  title: 'Hito programado',
  opens: 'Disponible el {date}',
  remaining: 'Faltan {n} días',
  titleTomorrow: 'Disponible mañana',
  remainingTomorrow: 'Queda 1 día',
}

function nearCenter(eastM: number, northM: number): LngLat {
  const [lng, lat] = MAP_CENTER
  const dLat = northM / 111_320
  const dLng = eastM / (111_320 * Math.cos((lat * Math.PI) / 180))
  return [lng + dLng, lat + dLat]
}

function demoText(topic: string, area: string): string {
  return [
    `Ejemplo de ficha interactiva centrada en ${topic} (${area}). Este contenido sustituye los datos de ejemplo para demostrar la integración de Vue 3, Pinia y Mapbox GL JS.`,
    `Al seleccionar un hito en el mapa o en la barra inferior, la cámara ejecuta una transición suave hasta las coordenadas configuradas y muestra su modelo 3D correspondiente junto con la escena aislada de TresJS.`,
    `Todos los textos, ubicaciones y modelos de esta versión pública son ficticios y neutros, pensados únicamente para evaluar la arquitectura frontend, la fluidez de cámara y la interfaz responsive.`,
  ].join('\n\n')
}

export const MONTHS: MonthEntry[] = [
  {
    id: 1,
    title: 'Mirador Urbano Norte',
    date: unlockDate(1),
    coords: nearCenter(0, 0),
    text: demoText('la vista panorámica inicial', 'zona norte'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5 },
    camera: { pitch: 45, facing: 30 },
  },
  {
    id: 2,
    title: 'Plaza del Parque Central',
    date: unlockDate(2),
    coords: nearCenter(250, 120),
    text: demoText('los espacios abiertos y zonas verdes', 'parque central'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5 },
    camera: { facing: 30 },
  },
  {
    id: 3,
    title: 'Estudio de Diseño Interior',
    date: unlockDate(3),
    coords: nearCenter(-300, -180),
    text: demoText('la distribución espacial de un interior', 'distrito residencial'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5 },
    camera: { zoom: 21, facing: 10 },
  },
  {
    id: 4,
    title: 'Intercambiador de Transporte',
    date: unlockDate(4),
    coords: nearCenter(600, -350),
    text: demoText('la movilidad urbana y paradas de autobús', 'corredor metropolitano'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5 },
    camera: { facing: 30 },
  },
  {
    id: 5,
    title: 'Galería de Arte Contemporáneo',
    date: unlockDate(5),
    coords: nearCenter(-700, 400),
    text: demoText('la exhibición de piezas visuales en el mapa', 'eje cultural'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5, rotation: [0, 0, 90] },
    camera: { facing: 8 },
  },
  {
    id: 6,
    title: 'Sala de Proyección Digital',
    date: unlockDate(6),
    coords: nearCenter(-6500, -3000),
    text: demoText('la visualización de espacios escénicos', 'área comercial'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5 },
    camera: { facing: 30 },
  },
  {
    id: 7,
    title: 'Paseo de la Ribera',
    date: unlockDate(7),
    coords: nearCenter(9000, -6000),
    text: demoText('los puntos de encuentro y rutas peatonales', 'sector este'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5 },
    camera: { facing: 30 },
  },
  {
    id: 8,
    title: 'Punto Fotográfico del Jardín',
    date: unlockDate(8),
    coords: nearCenter(4000, 2500),
    text: demoText('los encuadres y miradores fotográficos', 'jardín botánico'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5 },
  },
  {
    id: 9,
    title: 'Habitación Modelo de Hospedaje',
    date: unlockDate(9),
    coords: nearCenter(-17000, -19000),
    text: demoText('la representación tridimensional de estancias', 'zona sur'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5 },
    camera: { zoom: 21.7, pitch: 45, facing: 10 },
  },
  {
    id: 10,
    title: 'Corredor Sur · Sevilla',
    date: unlockDate(10),
    coords: [-5.9926, 37.3861],
    text: [
      'Ejemplo de hito interurbano conectado mediante ruta ferroviaria entre estaciones.',
      'Al activar este punto se habilita el desplazamiento entre terminales y un recorrido guiado por varios puntos de referencia de Sevilla.',
    ].join('\n\n'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5 },
    camera: { zoom: 20, pitch: 50, facing: 20 },
    tour: [
      { name: 'Mirador de la Encarnación', coords: [-5.9916, 37.3933], zoom: 17.4, bearing: 180 },
      { name: 'Entorno Catedralicio', coords: [-5.993, 37.386], zoom: 17.5, bearing: 60 },
      { name: 'Casco Histórico', coords: [-5.9886, 37.3862], zoom: 17.8, bearing: 120 },
      { name: 'Conjunto Monumental Sur', coords: [-5.9905, 37.3836], zoom: 17.5, bearing: 200 },
      { name: 'Campus Histórico', coords: [-5.9893, 37.3799], zoom: 17.5, bearing: 330 },
      { name: 'Jardines de Nervión', coords: [-5.9801, 37.3827], zoom: 17.5, bearing: 250 },
      { name: 'Recinto Deportivo', coords: [-5.9706, 37.3841], zoom: 16.6, bearing: 0 },
      { name: 'Plaza Monumental', coords: [-5.9869, 37.3772], zoom: 17.2, bearing: 300 },
      { name: 'Parque Urbano', coords: [-5.9872, 37.3728], zoom: 17.2, bearing: 90 },
      { name: 'Cruce del Guadalquivir', coords: [-5.993, 37.3676], zoom: 17.8, bearing: 80 },
      { name: 'Margen del Río', coords: [-5.9965, 37.3824], zoom: 18, bearing: 330 },
      { name: 'Complejo Ribera Oeste', coords: [-6.0095, 37.3921], zoom: 16.8, bearing: 180 },
    ],
  },
  {
    id: 11,
    title: 'Enlace de Conexión Local',
    date: unlockDate(11),
    coords: nearCenter(-120, 90),
    text: demoText('la continuidad de la red de puntos', 'núcleo urbano'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5 },
    camera: { facing: 30 },
  },
  {
    id: 12,
    title: 'Cierre del Recorrido',
    date: unlockDate(12),
    coords: nearCenter(420, -210),
    text: demoText('el cierre de la secuencia de demostración', 'sector noreste'),
    photos: [],
    model: { url: 'models/placeholder.glb', scale: 5 },
    camera: { facing: 30 },
  },
]
