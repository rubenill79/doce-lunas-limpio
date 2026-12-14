import { rename, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

// Plugin SOLO de desarrollo: deja que el editor del mapa (?editar) guarde las posiciones en
// src/data/places.json. El servidor de desarrollo está abierto a la red wifi (para probar en el
// móvil), así que el endpoint solo acepta peticiones desde este mismo ordenador y valida todo.

const ENDPOINT = '/__places'
const PLACES_FILE = fileURLToPath(new URL('../src/data/places.json', import.meta.url)).replace(/\\/g, '/')
const MAX_BYTES = 64 * 1024
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/

type Json = Record<string, unknown>

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const round = (v: number, d: number): number => Math.round(v * 10 ** d) / 10 ** d

/** Valida un ajuste de colocación y lo devuelve normalizado (o un texto con el error). */
function parsePlace(raw: unknown, where: string): Json | string {
  if (!isObject(raw)) return `${where}: debe ser un objeto`
  const out: Json = {}
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'coords') {
      if (!Array.isArray(value) || value.length !== 2 || !num(value[0], -180, 180) || !num(value[1], -90, 90)) {
        return `${where}.coords: se espera [lng, lat] válido`
      }
      out.coords = [round(value[0], 6), round(value[1], 6)]
    } else if (key === 'rotationZ') {
      if (!num(value, -360, 360)) return `${where}.rotationZ: fuera de rango`
      out.rotationZ = round(value, 1)
    } else if (key === 'scale') {
      if (!num(value, 0.01, 5000)) return `${where}.scale: fuera de rango`
      out.scale = round(value, 2)
    } else if (key === 'radius') {
      if (!num(value, 10, 2000)) return `${where}.radius: fuera de rango`
      out.radius = round(value, 0)
    } else if (key === 'elevation') {
      if (!num(value, -200, 2000)) return `${where}.elevation: fuera de rango`
      out.elevation = round(value, 1)
    } else {
      return `${where}: campo desconocido "${key}"`
    }
  }
  return out
}

/** Valida el fichero entero. Los ids de meses son 1..12; los de estación, texto simple. */
function parsePlaces(raw: unknown): { ok: Json } | { error: string } {
  if (!isObject(raw) || !isObject(raw.months) || !isObject(raw.stations)) {
    return { error: 'Se espera { months: {...}, stations: {...} }' }
  }
  if (Object.keys(raw).length !== 2) return { error: 'Campos de primer nivel desconocidos' }

  const months: Json = {}
  const monthKeys = Object.keys(raw.months).sort((a, b) => Number(a) - Number(b))
  for (const key of monthKeys) {
    if (!/^(?:[1-9]|1[0-2])$/.test(key)) return { error: `Mes inválido: "${key}"` }
    const place = parsePlace(raw.months[key], `months.${key}`)
    if (typeof place === 'string') return { error: place }
    months[key] = place
  }

  const stations: Json = {}
  for (const key of Object.keys(raw.stations).sort()) {
    if (!/^[a-z0-9-]{1,40}$/.test(key)) return { error: `Estación inválida: "${key}"` }
    const place = parsePlace(raw.stations[key], `stations.${key}`)
    if (typeof place === 'string') return { error: place }
    stations[key] = place
  }
  return { ok: { months, stations } }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let tooLarge = false
    req.on('data', (chunk: Buffer) => {
      if (tooLarge) return // se descarta el resto; la conexión se cierra tras responder 413
      size += chunk.length
      if (size > MAX_BYTES) {
        tooLarge = true
        reject(new Error('too-large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function reply(res: ServerResponse, status: number, message = ''): void {
  res.statusCode = status
  res.setHeader('content-type', 'text/plain; charset=utf-8')
  res.end(message)
}

/** Rechaza todo lo que no venga del propio ordenador y de esta misma página. */
function isLocalSameOrigin(req: IncomingMessage): boolean {
  if (!LOOPBACK.has(req.socket.remoteAddress ?? '')) return false
  if (!LOCAL_HOST.test(req.headers.host ?? '')) return false
  const fetchSite = req.headers['sec-fetch-site']
  if (fetchSite !== undefined && fetchSite !== 'same-origin') return false
  const origin = req.headers.origin
  if (origin !== undefined) {
    try {
      if (!LOCAL_HOST.test(new URL(origin).host)) return false
    } catch {
      return false
    }
  }
  return true
}

export function placesPlugin(): Plugin {
  return {
    name: 'diez-recuerdos:places',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(ENDPOINT, (req, res) => {
        void (async () => {
          if (req.method !== 'PUT') return reply(res, 405, 'Usa PUT')
          if (!isLocalSameOrigin(req)) return reply(res, 403, 'Solo desde este ordenador')
          if (!req.headers['content-type']?.startsWith('application/json')) return reply(res, 415, 'Se espera JSON')

          let body: string
          try {
            body = await readBody(req)
          } catch {
            // Responder primero y cerrar después: si se corta antes, el cliente no recibe el 413
            res.setHeader('connection', 'close')
            res.once('finish', () => req.destroy())
            return reply(res, 413, 'Cuerpo demasiado grande')
          }

          let parsed: unknown
          try {
            parsed = JSON.parse(body)
          } catch {
            return reply(res, 400, 'JSON inválido')
          }
          const result = parsePlaces(parsed)
          if ('error' in result) return reply(res, 400, result.error)

          // Escritura atómica: si algo falla a medias no queda un JSON roto
          const tmp = `${PLACES_FILE}.tmp`
          await writeFile(tmp, `${JSON.stringify(result.ok, null, 2)}\n`, 'utf8')
          await rename(tmp, PLACES_FILE)
          reply(res, 204)
        })().catch((e: unknown) => reply(res, 500, e instanceof Error ? e.message : 'Error al guardar'))
      })
    },
    // Al guardar, el navegador ya tiene esos valores: no recargar la página y perder la selección
    handleHotUpdate({ file }) {
      if (file.replace(/\\/g, '/') === PLACES_FILE) return []
    },
  }
}
