// Codificador mínimo de teselas vectoriales (Mapbox Vector Tile 2.1), sin dependencias: una sola capa de polígonos con
// propiedades numéricas. Es lo que necesitan los edificios de las ciudades (scripts/build-city-buildings.mjs).
// Especificación: https://github.com/mapbox/vector-tile-spec/tree/master/2.1

/** Escritor de protobuf: solo varints y campos con longitud, que es todo lo que usa el formato. */
class Writer {
  bytes = []

  varint(n) {
    while (n > 127) { this.bytes.push((n % 128) | 128); n = Math.floor(n / 128) }
    this.bytes.push(n)
  }

  tag(field, wire) { this.varint(field * 8 + wire) }

  /** Campo de tipo varint */
  uint(field, n) { this.tag(field, 0); this.varint(n) }

  /** Campo con longitud: texto, otro mensaje o una lista empaquetada de varints */
  raw(field, bytes) { this.tag(field, 2); this.varint(bytes.length); for (const b of bytes) this.bytes.push(b) }

  string(field, text) { this.raw(field, Buffer.from(text, 'utf8')) }

  packed(field, numbers) {
    const inner = new Writer()
    for (const n of numbers) inner.varint(n)
    this.raw(field, inner.bytes)
  }
}

const zigzag = (n) => (n << 1) ^ (n >> 31)
const command = (id, count) => id | (count << 3)

/** Área con signo de un anillo (fórmula del agrimensor) en coordenadas de tesela, donde Y crece hacia abajo. */
export function ringArea(ring) {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i]
    const [x1, y1] = ring[(i + 1) % ring.length]
    sum += x0 * y1 - x1 * y0
  }
  return sum / 2
}

/**
 * Geometría de un polígono: [exterior, ...huecos], cada anillo con ≥ 3 puntos enteros y sin repetir el primero al final.
 * El formato exige el exterior en sentido horario (área positiva con Y hacia abajo) y los huecos al revés.
 */
function polygonGeometry(rings) {
  const out = []
  let cx = 0
  let cy = 0
  rings.forEach((ring, index) => {
    const wanted = index === 0 ? 1 : -1
    const wound = Math.sign(ringArea(ring)) === wanted ? ring : [...ring].reverse()
    out.push(command(1, 1), zigzag(wound[0][0] - cx), zigzag(wound[0][1] - cy))
    cx = wound[0][0]
    cy = wound[0][1]
    out.push(command(2, wound.length - 1))
    for (let i = 1; i < wound.length; i++) {
      out.push(zigzag(wound[i][0] - cx), zigzag(wound[i][1] - cy))
      cx = wound[i][0]
      cy = wound[i][1]
    }
    out.push(command(7, 1))
  })
  return out
}

/**
 * Codifica una tesela con una capa de polígonos.
 * `features`: [{ properties: { clave: número entero }, polygon: [exterior, ...huecos] }] en coordenadas de tesela (0..extent).
 * Se puede salir un poco de ese rango: los edificios que cruzan el borde se guardan enteros.
 */
export function encodeTile({ layer = 'building', extent = 4096, features }) {
  const keys = []
  const values = []
  const keyIndex = new Map()
  const valueIndex = new Map()
  const index = (list, map, item) => {
    let i = map.get(item)
    if (i === undefined) { i = list.length; list.push(item); map.set(item, i) }
    return i
  }

  const layerWriter = new Writer()
  layerWriter.uint(15, 2) // versión de la especificación
  layerWriter.string(1, layer)
  for (const feature of features) {
    const tags = []
    for (const [key, value] of Object.entries(feature.properties)) tags.push(index(keys, keyIndex, key), index(values, valueIndex, value))
    const writer = new Writer()
    writer.packed(2, tags)
    writer.uint(3, 3) // tipo POLYGON
    writer.packed(4, polygonGeometry(feature.polygon))
    layerWriter.raw(2, writer.bytes)
  }
  for (const key of keys) layerWriter.string(3, key)
  for (const value of values) {
    const writer = new Writer()
    writer.uint(5, value) // uint_value
    layerWriter.raw(4, writer.bytes)
  }
  layerWriter.uint(5, extent)

  const tile = new Writer()
  tile.raw(3, layerWriter.bytes)
  return Buffer.from(tile.bytes)
}
