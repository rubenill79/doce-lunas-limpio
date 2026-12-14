// Genera public/data/ciudad/{z}/{x}/{y}.pbf: los edificios de OpenStreetMap de Madrid, Alcobendas, San Sebastián de los
// Reyes, Algete y Sevilla como teselas vectoriales estáticas (© colaboradores de OpenStreetMap, licencia ODbL).
// La web las dibuja en 3D desde el zoom 10, mucho antes de que lo haga Mapbox Standard (zoom 15), y solo descarga
// las teselas que se ven. Cuanto más lejos, menos edificios: solo los grandes y los altos, para no ahogar el móvil.
//
// Uso:  node scripts/build-city-buildings.mjs [--cache <carpeta>] [--cities madrid,algete]
//   --cache   guarda/reutiliza la descarga de Overpass (una consulta por cuadrícula de ~3 km; tarda unos 20-30 min)
//   --cities  solo esas ciudades (para probar); sin esto, las cinco
//
// Después de generar, copia los límites que imprime a CITY_BUILDINGS en src/config.ts.
//
// PRIVACIDAD: a Overpass solo se le piden los contornos de esos municipios y los edificios de sus cuadrículas: no se
// envía ningún sitio tuyo (el script anterior, que dibujaba una maqueta de 700 m alrededor de cada sitio, enviaba sus coordenadas).

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { encodeTile, ringArea } from './lib/mvt.mjs'

const OUT_DIR = fileURLToPath(new URL('../public/data/ciudad/', import.meta.url))

/** Municipios (relación de OSM con admin_level 8) y a qué fuente del mapa pertenecen: las que están juntas comparten límites. */
const CITIES = [
  { id: 'madrid', name: 'Madrid', relation: 5326784, group: 'madrid' },
  { id: 'alcobendas', name: 'Alcobendas', relation: 345878, group: 'madrid' },
  { id: 'sanse', name: 'San Sebastián de los Reyes', relation: 347596, group: 'madrid' },
  { id: 'algete', name: 'Algete', relation: 345875, group: 'madrid' },
  { id: 'sevilla', name: 'Sevilla', relation: 342563, group: 'sevilla' },
]

/**
 * Detalle por zoom de tesela. `minArea` (m²) y `minHeight` (m): entra el edificio que cumpla UNA de las dos (los altos se
 * ven desde lejos aunque su planta sea pequeña). `tolerance` es la simplificación de los contornos en unidades de tesela.
 * Hay 4.096 unidades por tesela: a zoom 14 una unidad son ~0,46 m; a zoom 10, ~7 m.
 */
const LOD = {
  10: { minArea: 15000, minHeight: 90, tolerance: 2 },
  11: { minArea: 6000, minHeight: 70, tolerance: 2 },
  12: { minArea: 2500, minHeight: 50, tolerance: 1.5 },
  13: { minArea: 700, minHeight: 35, tolerance: 1.5 },
  14: { minArea: 100, minHeight: 25, tolerance: 1 },
}
const MIN_ZOOM = 10
const MAX_ZOOM = 14
const EXTENT = 4096
/** Los límites de cada fuente se ajustan a la cuadrícula de este zoom, y se escriben todas las teselas de dentro (aunque estén vacías). */
const BOUNDS_ZOOM = 11

const CELL_LAT = 0.03
const CELL_LON = 0.04
const METERS_PER_LEVEL = 3
const BOUNDARY_TOLERANCE_DEG = 0.00015 // ~17 m: el contorno del municipio se simplifica para comprobar rápido qué edificios caen dentro

const args = process.argv.slice(2)
const argValue = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null)
const CACHE = argValue('--cache')
const ONLY = argValue('--cities')?.split(',') ?? null
if (CACHE) mkdirSync(CACHE, { recursive: true })

// --- Overpass ---
// Los servidores públicos fallan a ratos: se prueban por orden y se reintenta con espera
const SERVERS = [
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
]
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function overpass(name, query) {
  // El nombre de la caché lleva un resumen de la consulta: si cambia la consulta, no se reutilizan datos viejos
  const file = CACHE ? join(CACHE, `${name}-${createHash('sha1').update(query).digest('hex').slice(0, 8)}.json`) : null
  if (file && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  for (let attempt = 0; attempt < 3; attempt++) {
    for (const url of SERVERS) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          body: `data=${encodeURIComponent(query)}`,
          headers: {
            'content-type': 'application/x-www-form-urlencoded',
            accept: 'application/json',
            'user-agent': 'doce-recuerdos-personal-project/0.1 (private gift app)',
          },
          signal: AbortSignal.timeout(180000),
        })
        if (!res.ok) {
          console.log(`  ${new URL(url).host}: HTTP ${res.status}, pruebo el siguiente`)
          continue
        }
        const text = await res.text()
        const json = JSON.parse(text)
        if (json.remark?.includes('error')) {
          console.log(`  ${new URL(url).host}: ${json.remark.slice(0, 90)}, pruebo el siguiente`)
          continue
        }
        if (file) writeFileSync(file, text)
        await sleep(700) // un respiro entre consultas: son servidores compartidos
        return json
      } catch (error) {
        console.log(`  ${new URL(url).host}: ${error.name === 'TimeoutError' ? 'sin respuesta' : error.message}, pruebo el siguiente`)
      }
    }
    await sleep(15000 * (attempt + 1))
  }
  throw new Error(`Overpass no respondió para ${name}`)
}

// --- Geometría de OSM ---
const round = (n) => Number(n.toFixed(6))
const toCoords = (geometry) => geometry.map((p) => [round(p.lon), round(p.lat)])
const same = (a, b) => a[0] === b[0] && a[1] === b[1]
const isClosed = (r) => r.length >= 4 && same(r[0], r[r.length - 1])

/** Une tramos sueltos (los muros de un multipolígono vienen en varias vías) en anillos cerrados. */
function assembleRings(segments) {
  const pool = segments.map((s) => s.slice())
  const rings = []
  while (pool.length) {
    let ring = pool.pop()
    while (!isClosed(ring) && pool.length) {
      const end = ring[ring.length - 1]
      const i = pool.findIndex((s) => same(s[0], end) || same(s[s.length - 1], end))
      if (i < 0) break
      let next = pool.splice(i, 1)[0]
      if (!same(next[0], end)) next = next.reverse()
      ring = ring.concat(next.slice(1))
    }
    if (isClosed(ring)) rings.push(ring)
  }
  return rings
}

/** ¿Está el punto dentro del anillo? (rayo hacia la derecha) */
function inside(point, ring) {
  let result = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > point[1] !== yj > point[1] && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi) result = !result
  }
  return result
}

/** Polígonos de un elemento de OSM: [[exterior, ...huecos]]. */
function polygonsOf(element) {
  if (element.type === 'way') {
    const ring = toCoords(element.geometry ?? [])
    return isClosed(ring) ? [[ring]] : []
  }
  const members = (element.members ?? []).filter((m) => m.type === 'way' && m.geometry)
  const outers = assembleRings(members.filter((m) => m.role !== 'inner').map((m) => toCoords(m.geometry)))
  const inners = assembleRings(members.filter((m) => m.role === 'inner').map((m) => toCoords(m.geometry)))
  return outers.map((outer) => [outer, ...inners.filter((inner) => inside(inner[0], outer))])
}

/** Douglas-Peucker sobre un camino abierto. Devuelve los puntos que se quedan (siempre los dos extremos). */
function simplifyPath(path, tolerance) {
  if (path.length <= 2) return path
  const keep = new Uint8Array(path.length)
  keep[0] = keep[path.length - 1] = 1
  const stack = [[0, path.length - 1]]
  const tol2 = tolerance * tolerance
  while (stack.length) {
    const [a, b] = stack.pop()
    const [ax, ay] = path[a]
    const dx = path[b][0] - ax
    const dy = path[b][1] - ay
    const len2 = dx * dx + dy * dy
    let far = -1
    let best = tol2
    for (let i = a + 1; i < b; i++) {
      const px = path[i][0] - ax
      const py = path[i][1] - ay
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / len2))
      const d2 = (px - t * dx) ** 2 + (py - t * dy) ** 2
      if (d2 > best) { best = d2; far = i }
    }
    if (far > -1) { keep[far] = 1; stack.push([a, far], [far, b]) }
  }
  return path.filter((_, i) => keep[i])
}

/** Simplifica un anillo cerrado (sin repetir el primer punto al final): lo parte por el punto más lejano del primero. */
function simplifyRing(ring, tolerance) {
  if (ring.length <= 4) return ring
  let far = 0
  let best = -1
  for (let i = 1; i < ring.length; i++) {
    const d = (ring[i][0] - ring[0][0]) ** 2 + (ring[i][1] - ring[0][1]) ** 2
    if (d > best) { best = d; far = i }
  }
  const a = simplifyPath(ring.slice(0, far + 1), tolerance)
  const b = simplifyPath([...ring.slice(far), ring[0]], tolerance)
  return [...a.slice(0, -1), ...b.slice(0, -1)]
}

// --- Municipios ---
const wanted = CITIES.filter((c) => !ONLY || ONLY.includes(c.id))
if (wanted.length === 0) throw new Error(`Ninguna ciudad coincide con --cities ${ONLY}`)

console.log(`Municipios: ${wanted.map((c) => c.name).join(', ')}`)
for (const city of wanted) {
  const data = await overpass(`limite-${city.id}`, `[out:json][timeout:120];rel(${city.relation});out geom;`)
  const relation = data.elements.find((e) => e.type === 'relation')
  if (!relation) throw new Error(`No hay relación ${city.relation} (${city.name})`)
  if (relation.tags?.name !== city.name || relation.tags?.admin_level !== '8') throw new Error(`La relación ${city.relation} no es ${city.name}`)
  const members = relation.members.filter((m) => m.type === 'way' && m.geometry)
  const outers = assembleRings(members.filter((m) => m.role === 'outer').map((m) => toCoords(m.geometry)))
  const inners = assembleRings(members.filter((m) => m.role === 'inner').map((m) => toCoords(m.geometry)))
  const simple = (ring) => simplifyRing(ring.slice(0, -1), BOUNDARY_TOLERANCE_DEG)
  city.polygons = outers.map((outer) => {
    const ring = simple(outer)
    const xs = ring.map((p) => p[0])
    const ys = ring.map((p) => p[1])
    return {
      ring,
      holes: inners.filter((hole) => inside(hole[0], outer)).map(simple),
      bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    }
  })
  city.bbox = [
    Math.min(...city.polygons.map((p) => p.bbox[0])),
    Math.min(...city.polygons.map((p) => p.bbox[1])),
    Math.max(...city.polygons.map((p) => p.bbox[2])),
    Math.max(...city.polygons.map((p) => p.bbox[3])),
  ]
  console.log(`  ${city.name}: ${city.polygons.length} contorno(s), ${city.polygons.reduce((n, p) => n + p.ring.length, 0)} puntos, bbox ${city.bbox.map((v) => v.toFixed(3))}`)
}

const polygons = wanted.flatMap((c) => c.polygons)
/** ¿Cae el punto dentro de alguno de los municipios (y fuera de sus enclaves)? */
const inCities = (lon, lat) =>
  polygons.some((p) => lon >= p.bbox[0] && lon <= p.bbox[2] && lat >= p.bbox[1] && lat <= p.bbox[3] && inside([lon, lat], p.ring) && !p.holes.some((h) => inside([lon, lat], h)))

// --- Cuadrícula de descarga: solo las celdas que tocan algún municipio ---
function cellsOf(city) {
  const cells = []
  const lat0 = Math.floor(city.bbox[1] / CELL_LAT) * CELL_LAT
  const lon0 = Math.floor(city.bbox[0] / CELL_LON) * CELL_LON
  for (let south = lat0; south < city.bbox[3]; south += CELL_LAT) {
    for (let west = lon0; west < city.bbox[2]; west += CELL_LON) {
      const touches =
        [0, 0.25, 0.5, 0.75, 1].some((fy) => [0, 0.25, 0.5, 0.75, 1].some((fx) => inCities(west + fx * CELL_LON, south + fy * CELL_LAT))) ||
        polygons.some((p) => p.ring.some(([lon, lat]) => lon >= west && lon <= west + CELL_LON && lat >= south && lat <= south + CELL_LAT))
      if (touches) cells.push([south, west, south + CELL_LAT, west + CELL_LON].map((v) => Number(v.toFixed(5))))
    }
  }
  return cells
}
const cells = new Map()
for (const city of wanted) for (const cell of cellsOf(city)) cells.set(cell.join(','), cell)
console.log(`Cuadrícula: ${cells.size} celdas de ${CELL_LAT}° × ${CELL_LON}°`)

// --- Alturas ---
const parseMeters = (v) => {
  const m = /^\s*(-?\d+(?:[.,]\d+)?)/.exec(v ?? '')
  return m ? Number(m[1].replace(',', '.')) : null
}
/** Altura por defecto según el tipo de edificio, cuando OSM no dice la altura ni las plantas. */
const DEFAULT_HEIGHT = {
  house: 6, detached: 6, semidetached_house: 6, terrace: 6, bungalow: 4, farm: 6,
  garage: 3, garages: 3, carport: 3, shed: 3, hut: 3, kiosk: 3, roof: 4, service: 4,
  apartments: 15, residential: 12, dormitory: 12,
  commercial: 12, retail: 8, office: 15, hotel: 15, hospital: 15, university: 12, school: 10,
  church: 16, cathedral: 25, chapel: 8, industrial: 8, warehouse: 8, train_station: 12,
}
function heightOf(tags) {
  const h = parseMeters(tags.height)
  if (h !== null && h > 0) return Math.min(h, 400)
  const levels = Number(tags['building:levels'])
  if (Number.isFinite(levels) && levels > 0) return Math.min(levels * METERS_PER_LEVEL + 1, 400)
  return DEFAULT_HEIGHT[tags.building] ?? 9
}
function minHeightOf(tags) {
  const h = parseMeters(tags.min_height)
  if (h !== null && h > 0) return h
  const level = Number(tags['building:min_level'])
  return Number.isFinite(level) && level > 0 ? level * METERS_PER_LEVEL : 0
}

/** Área de un anillo en m² (proyección plana local, de sobra para un edificio). */
function areaM2(ring) {
  const [lon0, lat0] = ring[0]
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180)
  const flat = ring.slice(0, -1).map(([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * 110574])
  return Math.abs(ringArea(flat))
}

// --- Descarga y filtrado ---
const buildings = []
const seen = new Set()
let omitted = 0
let outside = 0
let n = 0
for (const [south, west, north, east] of cells.values()) {
  n++
  const bbox = `${south},${west},${north},${east}`
  // `out geom` a secas: con `tags` detrás se pierden los miembros de las relaciones y los edificios con patio desaparecen
  const query = `[out:json][timeout:170];(way["building"](${bbox});relation["building"]["type"="multipolygon"](${bbox}););out geom;`
  const data = await overpass(`celda-${south}-${west}`, query)
  let added = 0
  for (const el of data.elements) {
    const key = `${el.type}/${el.id}`
    const tags = el.tags ?? {}
    if (seen.has(key) || tags.building === 'no' || tags.location === 'underground') continue
    seen.add(key)
    const polys = polygonsOf(el)
    if (polys.length === 0) { omitted++; continue }
    const height = Math.round(heightOf(tags))
    const minHeight = Math.round(minHeightOf(tags))
    for (const rings of polys) {
      const outer = rings[0]
      const lon = outer.reduce((s, p) => s + p[0], 0) / outer.length
      const lat = outer.reduce((s, p) => s + p[1], 0) / outer.length
      if (!inCities(lon, lat)) { outside++; continue }
      buildings.push({ rings: rings.map((r) => r.slice(0, -1)), height, minHeight: minHeight > 0 && minHeight < height ? minHeight : 0, area: areaM2(outer) })
      added++
    }
  }
  if (n % 10 === 0 || n === cells.size) console.log(`  celda ${n}/${cells.size}: +${added} (total ${buildings.length}, fuera del municipio ${outside}, sin geometría ${omitted})`)
}
console.log(`Edificios dentro de los municipios: ${buildings.length}`)

// --- Teselas ---
const lonToX = (lon, z) => ((lon + 180) / 360) * 2 ** z
const latToY = (lat, z) => {
  const s = Math.sin((lat * Math.PI) / 180)
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z
}
const xToLon = (x, z) => (x / 2 ** z) * 360 - 180
const yToLat = (y, z) => (180 / Math.PI) * Math.atan(Math.sinh(Math.PI - (2 * Math.PI * y) / 2 ** z))

/** Límites de cada fuente: rectángulo de la cuadrícula del zoom BOUNDS_ZOOM que cubre sus municipios. */
const groups = new Map()
for (const city of wanted) {
  const g = groups.get(city.group) ?? { id: city.group, bbox: [Infinity, Infinity, -Infinity, -Infinity] }
  g.bbox = [Math.min(g.bbox[0], city.bbox[0]), Math.min(g.bbox[1], city.bbox[1]), Math.max(g.bbox[2], city.bbox[2]), Math.max(g.bbox[3], city.bbox[3])]
  groups.set(city.group, g)
}
const EPS = 1e-6
for (const g of groups.values()) {
  const x0 = Math.floor(lonToX(g.bbox[0], BOUNDS_ZOOM))
  const x1 = Math.floor(lonToX(g.bbox[2], BOUNDS_ZOOM))
  const y0 = Math.floor(latToY(g.bbox[3], BOUNDS_ZOOM))
  const y1 = Math.floor(latToY(g.bbox[1], BOUNDS_ZOOM))
  // Un pelín hacia dentro: así Mapbox no pide teselas que quedan justo fuera de lo escrito
  g.bounds = [xToLon(x0, BOUNDS_ZOOM) + EPS, yToLat(y1 + 1, BOUNDS_ZOOM) + EPS, xToLon(x1 + 1, BOUNDS_ZOOM) - EPS, yToLat(y0, BOUNDS_ZOOM) - EPS].map((v) => Number(v.toFixed(6)))
}

rmSync(OUT_DIR, { recursive: true, force: true })
const stats = []
for (let z = MIN_ZOOM; z <= MAX_ZOOM; z++) {
  const lod = LOD[z]
  const picked = buildings.filter((b) => b.area >= lod.minArea || b.height >= lod.minHeight)
  const tiles = new Map() // "x/y" → características
  for (const b of picked) {
    const world = b.rings.map((ring) => ring.map(([lon, lat]) => [lonToX(lon, z), latToY(lat, z)]))
    const outer = world[0]
    const x0 = Math.floor(Math.min(...outer.map((p) => p[0])))
    const x1 = Math.floor(Math.max(...outer.map((p) => p[0])))
    const y0 = Math.floor(Math.min(...outer.map((p) => p[1])))
    const y1 = Math.floor(Math.max(...outer.map((p) => p[1])))
    for (let tx = x0; tx <= x1; tx++) {
      for (let ty = y0; ty <= y1; ty++) {
        // A enteros de tesela, sin puntos repetidos, y simplificado; null si el anillo se queda en nada
        const prepare = (ring) => {
          const pts = []
          for (const [wx, wy] of ring) {
            const p = [Math.round((wx - tx) * EXTENT), Math.round((wy - ty) * EXTENT)]
            const last = pts[pts.length - 1]
            if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p)
          }
          if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop()
          const simple = simplifyRing(pts, lod.tolerance)
          return simple.length >= 3 && Math.abs(ringArea(simple)) >= 2 ? simple : null
        }
        const exterior = prepare(world[0])
        if (!exterior) continue // sin exterior no hay edificio, ni huecos que pintar
        const polygon = [exterior, ...world.slice(1).map(prepare).filter(Boolean)]
        const key = `${tx}/${ty}`
        const list = tiles.get(key) ?? []
        list.push({ properties: b.minHeight ? { height: b.height, min_height: b.minHeight } : { height: b.height }, polygon })
        tiles.set(key, list)
      }
    }
  }

  // Todas las teselas de dentro de los límites, aunque estén vacías: así Mapbox nunca pide una que no existe
  let files = 0
  let nonEmpty = 0
  let features = 0
  let bytes = 0
  let biggest = { n: 0, key: '' }
  for (const g of groups.values()) {
    const xa = Math.floor(lonToX(g.bounds[0], z))
    const xb = Math.floor(lonToX(g.bounds[2], z))
    const ya = Math.floor(latToY(g.bounds[3], z))
    const yb = Math.floor(latToY(g.bounds[1], z))
    for (let x = xa; x <= xb; x++) {
      for (let y = ya; y <= yb; y++) {
        const list = tiles.get(`${x}/${y}`) ?? []
        const file = join(OUT_DIR, String(z), String(x), `${y}.pbf`)
        mkdirSync(dirname(file), { recursive: true })
        const gz = gzipSync(encodeTile({ extent: EXTENT, features: list }), { level: 9 })
        writeFileSync(file, gz)
        files++
        bytes += gz.length
        if (list.length) { nonEmpty++; features += list.length }
        if (list.length > biggest.n) biggest = { n: list.length, key: `${z}/${x}/${y}` }
      }
    }
  }
  stats.push({ z, buildings: picked.length, files, nonEmpty, features, kb: Math.round(bytes / 1024), biggest })
  console.log(`z${z}: ${picked.length} edificios → ${files} teselas (${nonEmpty} con edificios), ${features} características, ${Math.round(bytes / 1024)} KB gz; la mayor ${biggest.key} con ${biggest.n}`)
}

const totalKb = stats.reduce((s, x) => s + x.kb, 0)
const totalFiles = stats.reduce((s, x) => s + x.files, 0)
console.log(`\nTotal: ${totalFiles} archivos, ${(totalKb / 1024).toFixed(1)} MB → ${OUT_DIR}`)
console.log('Límites de las fuentes (CITY_BUILDINGS en src/config.ts):')
for (const g of groups.values()) console.log(`  ${g.id}: [${g.bounds.join(', ')}]`)
