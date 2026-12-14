// Utilidades comunes de los generadores de modelos (scripts/build-*-glb.mjs): escriben un glTF binario
// a mano, sin dependencias. Las piezas se dibujan con cajas y prismas; cada `Mesh` es un material.
// Al exportar, las caras de distinto material que quedan en el mismo plano se separan unos milímetros (ver coplanar.mjs).

import { separateCoplanar } from './coplanar.mjs'

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l) }

export class Mesh {
  positions = []; normals = []; indices = []

  /**
   * `k` multiplica todas las medidas: permite dibujar en metros reales y exportar a otra escala. `offset` ([x, y, z], ya en
   * las unidades de salida) traslada la malla entera: sirve para colocar una pieza dibujada aparte (la pareja) donde toque.
   */
  constructor(k = 1, offset = null) { this.k = k; this.offset = offset }

  quad(a, b, c, d) {
    const n = norm(cross(sub(b, a), sub(c, a)))
    const base = this.positions.length / 3
    const o = this.offset
    for (const p of [a, b, c, d]) {
      this.positions.push(...(o ? [p[0] * this.k + o[0], p[1] * this.k + o[1], p[2] * this.k + o[2]] : [p[0] * this.k, p[1] * this.k, p[2] * this.k]))
      this.normals.push(...n)
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  /** Sólido convexo de caras cuadriláteras: da la vuelta a las que quedan mirando hacia dentro. */
  solid(points, faces) {
    const centroid = points.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v) => v / points.length)
    for (const face of faces) {
      const [a, b, c, d] = face.map((i) => points[i])
      const center = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]
      const outward = dot(cross(sub(b, a), sub(c, a)), sub(center, centroid)) > 0
      this.quad(...(outward ? [a, b, c, d] : [d, c, b, a]))
    }
  }

  /** Perfil de cuatro puntos [y, z] extruido a lo largo de X (permite piezas inclinadas). */
  extrude(x0, x1, profile) {
    const points = [...profile.map(([y, z]) => [x0, y, z]), ...profile.map(([y, z]) => [x1, y, z])]
    this.solid(points, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
  }

  box(x0, x1, y0, y1, z0, z1) {
    this.extrude(x0, x1, [[y0, z0], [y1, z0], [y1, z1], [y0, z1]])
  }

  /**
   * Caja que se gira alrededor del eje Z (se inclina hacia un lado, vista de frente). `turns` son pares
   * [[x, y], grados] que se aplican en orden: así una cabeza gira sobre el cuello y luego con todo el tronco.
   * Un giro positivo lleva la parte de arriba hacia -X.
   */
  tiltedBox(x0, x1, y0, y1, z0, z1, turns = []) {
    const turn = ([x, y, z], [[px, py], deg]) => {
      const a = (deg * Math.PI) / 180
      const dx = x - px
      const dy = y - py
      return [px + dx * Math.cos(a) - dy * Math.sin(a), py + dx * Math.sin(a) + dy * Math.cos(a), z]
    }
    const corners = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]
    this.solid(corners.map((corner) => turns.reduce(turn, corner)), [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
  }
}

export const mat = (name, color, rough, emissive) => ({
  name,
  pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: 0.1, roughnessFactor: rough },
  ...(emissive ? { emissiveFactor: emissive } : {}),
})

/**
 * Empaqueta primitivas { positions, normals, indices, material } en un .glb. `base` es el resto del glTF:
 * asset, scene, scenes, nodes, materials y `meshes: [{ name }]` (la primitiva se cuelga de esa malla).
 */
export function packGlb(base, primitivesData) {
  const chunks = []; const bufferViews = []; const accessors = []; let offset = 0
  const push = (buf, target) => {
    const padded = Buffer.alloc(Math.ceil(buf.length / 4) * 4); buf.copy(padded)
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, target })
    chunks.push(padded); offset += padded.length
    return bufferViews.length - 1
  }
  const primitives = primitivesData.map((m) => {
    const count = m.positions.length / 3
    const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity]
    for (let k = 0; k < m.positions.length; k += 3) for (let j = 0; j < 3; j++) {
      min[j] = Math.min(min[j], m.positions[k + j]); max[j] = Math.max(max[j], m.positions[k + j])
    }
    const wide = count > 65535
    const aPos = accessors.push({ bufferView: push(Buffer.from(new Float32Array(m.positions).buffer), 34962), componentType: 5126, count, type: 'VEC3', min, max }) - 1
    const aNor = accessors.push({ bufferView: push(Buffer.from(new Float32Array(m.normals).buffer), 34962), componentType: 5126, count, type: 'VEC3' }) - 1
    const indices = wide ? new Uint32Array(m.indices) : new Uint16Array(m.indices)
    const aIdx = accessors.push({ bufferView: push(Buffer.from(indices.buffer), 34963), componentType: wide ? 5125 : 5123, count: m.indices.length, type: 'SCALAR' }) - 1
    return { attributes: { POSITION: aPos, NORMAL: aNor }, indices: aIdx, material: m.material, mode: 4 }
  })
  const gltf = {
    ...base,
    meshes: [{ ...base.meshes[0], primitives }],
    buffers: [{ byteLength: offset }], bufferViews, accessors,
  }
  const bin = Buffer.concat(chunks)
  let json = Buffer.from(JSON.stringify(gltf), 'utf8')
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)])
  const total = 12 + 8 + json.length + 8 + bin.length
  const header = Buffer.alloc(12); header.write('glTF', 0, 'ascii'); header.writeUInt32LE(2, 4); header.writeUInt32LE(total, 8)
  const jh = Buffer.alloc(8); jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4)
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4)
  return Buffer.concat([header, jh, json, bh, bin])
}

/**
 * Lee un .glb sencillo (una malla, solo POSITION y NORMAL, sin texturas) y devuelve { base, primitives }, lo que
 * `packGlb` necesita para volver a escribirlo. Sirve para retocar modelos que no tienen generador.
 */
export function parseGlb(glb) {
  const jsonLength = glb.readUInt32LE(12)
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'))
  const binStart = 20 + jsonLength + 8
  const bin = glb.subarray(binStart, binStart + json.buffers[0].byteLength)
  if (json.meshes.length !== 1 || json.images || json.textures || json.animations || json.skins) throw new Error('solo se admiten .glb de una malla sin texturas ni animaciones')
  const read = (index, Type) => {
    const accessor = json.accessors[index]
    const view = json.bufferViews[accessor.bufferView]
    const comps = { SCALAR: 1, VEC3: 3 }[accessor.type]
    const start = bin.byteOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
    return Array.from(new Type(bin.buffer.slice(start, start + accessor.count * comps * Type.BYTES_PER_ELEMENT)))
  }
  const indexType = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array }
  const primitives = json.meshes[0].primitives.map((p) => {
    const extra = Object.keys(p.attributes).filter((name) => name !== 'POSITION' && name !== 'NORMAL')
    if (extra.length || !('NORMAL' in p.attributes) || (p.mode ?? 4) !== 4) throw new Error('solo se admiten triángulos con POSITION y NORMAL')
    const positions = read(p.attributes.POSITION, Float32Array)
    const indices = p.indices === undefined
      ? Array.from({ length: positions.length / 3 }, (_, i) => i)
      : read(p.indices, indexType[json.accessors[p.indices].componentType])
    return { positions, normals: read(p.attributes.NORMAL, Float32Array), indices, material: p.material }
  })
  const { buffers, bufferViews, accessors, ...base } = json
  return { base, primitives }
}

export function buildGlb(name, meshes, materials, generator = 'doce-recuerdos') {
  const base = { asset: { version: '2.0', generator }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0 }], meshes: [{ name }], materials }
  const separated = separateCoplanar(meshes.map((m, i) => ({ positions: m.positions, normals: m.normals, indices: m.indices, material: i })))
  if (separated.moved) console.log(`  ${name}: ${separated.moved} caras separadas de otras de distinto material que estaban en su mismo plano (evita el parpadeo de colores)`)
  return packGlb(base, separated.primitives)
}
