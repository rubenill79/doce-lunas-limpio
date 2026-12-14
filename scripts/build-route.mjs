// Genera src/data/routes/madrid-sevilla.json: el trazado real de la vía entre dos estaciones a partir
// de OpenStreetMap (© colaboradores de OpenStreetMap, licencia ODbL).
//
// Uso:  node scripts/build-route.mjs [--cache <carpeta>]
//   --cache  guarda/reutiliza las descargas de Overpass (son ~3 MB y el servicio a veces va lento)
//
// Cómo funciona: descarga los tramos de alta velocidad entre Madrid y Sevilla y las vías de los
// alrededores de cada estación, monta un grafo con ellas y busca el camino más corto entre las dos
// estaciones. Luego simplifica la línea (Douglas-Peucker) para que pese poco.
// Es un script de una sola vez: el JSON resultante es lo que usa la web, no hace falta repetirlo.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('../src/data/routes/madrid-sevilla.json', import.meta.url))

// Posiciones aproximadas de las estaciones; el script usa el nodo de vía más cercano a cada una
const FROM = { name: 'Madrid-Puerta de Atocha', lng: -3.6892, lat: 40.4065 }
const TO = { name: 'Sevilla-Santa Justa', lng: -5.9753, lat: 37.3922 }
const SIMPLIFY_METERS = 20
const AROUND_METERS = 16000

const cacheArg = process.argv.indexOf('--cache')
const CACHE = cacheArg > -1 ? process.argv[cacheArg + 1] : null
if (CACHE) mkdirSync(CACHE, { recursive: true })

const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
]

async function overpass(name, query) {
  const file = CACHE ? join(CACHE, `${name}.json`) : null
  if (file && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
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
        signal: AbortSignal.timeout(150000),
      })
      if (!res.ok) continue
      const text = await res.text()
      if (file) writeFileSync(file, text)
      return JSON.parse(text)
    } catch {
      /* probar el siguiente servidor */
    }
  }
  throw new Error(`Overpass no respondió para ${name}`)
}

// --- Geometría (metros) ---
const R = 6371008.8
const rad = (d) => (d * Math.PI) / 180
function haversine(a, b) {
  const dLat = rad(b[1] - a[1])
  const dLng = rad(b[0] - a[0])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** Douglas-Peucker sobre una proyección plana local (suficiente para tolerancias de decenas de metros). */
function simplify(points, tolerance) {
  const lat0 = rad(points[0][1])
  const xy = points.map(([lng, lat]) => [rad(lng) * Math.cos(lat0) * R, rad(lat) * R])
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const [ax, ay] = xy[a]
    const [bx, by] = xy[b]
    const len = Math.hypot(bx - ax, by - ay) || 1e-9
    let worst = -1
    let worstD = tolerance
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((by - ay) * xy[i][0] - (bx - ax) * xy[i][1] + bx * ay - by * ax) / len
      if (d > worstD) { worstD = d; worst = i }
    }
    if (worst > -1) {
      keep[worst] = 1
      stack.push([a, worst], [worst, b])
    }
  }
  return points.filter((_, i) => keep[i])
}

// --- Grafo ---
const nodes = new Map() // clave -> { id, lng, lat, edges: [[id, metros]] , hs: bool }
const list = []
function nodeFor(lng, lat) {
  const key = `${lng.toFixed(7)},${lat.toFixed(7)}`
  let n = nodes.get(key)
  if (!n) {
    n = { id: list.length, lng, lat, edges: [], hs: false }
    nodes.set(key, n)
    list.push(n)
  }
  return n
}

function addWays(elements, highSpeed) {
  for (const way of elements) {
    if (way.type !== 'way' || !way.geometry) continue
    let prev = null
    for (const { lon, lat } of way.geometry) {
      const n = nodeFor(lon, lat)
      if (highSpeed) n.hs = true
      if (prev && prev !== n) {
        const d = haversine([prev.lng, prev.lat], [n.lng, n.lat])
        prev.edges.push([n.id, d])
        n.edges.push([prev.id, d])
      }
      prev = n
    }
  }
}

// Cola de prioridad mínima
class Heap {
  items = []
  push(item) {
    this.items.push(item)
    let i = this.items.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (this.items[p][0] <= this.items[i][0]) break
      ;[this.items[p], this.items[i]] = [this.items[i], this.items[p]]
      i = p
    }
  }
  pop() {
    const top = this.items[0]
    const last = this.items.pop()
    if (this.items.length) {
      this.items[0] = last
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < this.items.length && this.items[l][0] < this.items[m][0]) m = l
        if (r < this.items.length && this.items[r][0] < this.items[m][0]) m = r
        if (m === i) break
        ;[this.items[m], this.items[i]] = [this.items[i], this.items[m]]
        i = m
      }
    }
    return top
  }
  get size() {
    return this.items.length
  }
}

// --- Ejecución ---
console.log('Descargando datos de OpenStreetMap…')
const around = (p) => `[out:json][timeout:100];way["railway"="rail"][!"service"](around:${AROUND_METERS},${p.lat},${p.lng});out geom qt;`
const [hs, madrid, sevilla] = await Promise.all([
  overpass('osm-hs', '[out:json][timeout:120];way["railway"="rail"]["highspeed"="yes"](37.30,-6.10,40.50,-3.50);out geom qt;'),
  overpass('osm-madrid', around(FROM)),
  overpass('osm-sevilla', around(TO)),
])
addWays(madrid.elements, false)
addWays(sevilla.elements, false)
addWays(hs.elements, true) // al final: marca como alta velocidad los nodos que ya existían
console.log(`Grafo: ${list.length} nodos (${hs.elements.length} tramos de alta velocidad)`)

// Componentes conexos: las estaciones tienen vías de ancho ibérico y de ancho estándar sin conexión.
// Nos quedamos con la componente que contiene la línea de alta velocidad.
const comp = new Int32Array(list.length).fill(-1)
const compSize = []
const compHs = []
for (const start of list) {
  if (comp[start.id] !== -1) continue
  const c = compSize.length
  let size = 0
  let hsCount = 0
  const stack = [start.id]
  comp[start.id] = c
  while (stack.length) {
    const n = list[stack.pop()]
    size++
    if (n.hs) hsCount++
    for (const [to] of n.edges) {
      if (comp[to] === -1) { comp[to] = c; stack.push(to) }
    }
  }
  compSize.push(size)
  compHs.push(hsCount)
}
const main = compHs.indexOf(Math.max(...compHs))
console.log(`Componente principal de alta velocidad: ${compSize[main]} nodos (de ${compSize.length} componentes)`)

function nearest(p) {
  let best = null
  let bestD = Infinity
  for (const n of list) {
    if (comp[n.id] !== main) continue
    const d = haversine([p.lng, p.lat], [n.lng, n.lat])
    if (d < bestD) { bestD = d; best = n }
  }
  return { node: best, meters: bestD }
}
const a = nearest(FROM)
const b = nearest(TO)
console.log(`Nodo de vía más cercano a ${FROM.name}: a ${a.meters.toFixed(0)} m`)
console.log(`Nodo de vía más cercano a ${TO.name}: a ${b.meters.toFixed(0)} m`)
if (a.meters > 3000 || b.meters > 3000) throw new Error('La vía más cercana está demasiado lejos de una estación')

// Dijkstra
const dist = new Float64Array(list.length).fill(Infinity)
const prev = new Int32Array(list.length).fill(-1)
const heap = new Heap()
dist[a.node.id] = 0
heap.push([0, a.node.id])
while (heap.size) {
  const [d, id] = heap.pop()
  if (d > dist[id]) continue
  if (id === b.node.id) break
  for (const [to, w] of list[id].edges) {
    const nd = d + w
    if (nd < dist[to]) { dist[to] = nd; prev[to] = id; heap.push([nd, to]) }
  }
}
if (!Number.isFinite(dist[b.node.id])) throw new Error('No hay camino entre las dos estaciones con los datos descargados')

const path = []
for (let id = b.node.id; id !== -1; id = prev[id]) path.push([list[id].lng, list[id].lat])
path.reverse()
const lengthKm = dist[b.node.id] / 1000
const simple = simplify(path, SIMPLIFY_METERS).map(([lng, lat]) => [Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5])
console.log(`Camino: ${lengthKm.toFixed(1)} km, ${path.length} puntos -> ${simple.length} tras simplificar (${SIMPLIFY_METERS} m)`)

mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(
  OUT,
  `${JSON.stringify({
    type: 'Feature',
    properties: {
      name: `${FROM.name} → ${TO.name}`,
      lengthKm: Math.round(lengthKm * 10) / 10,
      attribution: '© colaboradores de OpenStreetMap (ODbL)',
    },
    geometry: { type: 'LineString', coordinates: simple },
  })}\n`,
)
console.log(`Escrito ${OUT}`)
