// Separa las caras de distinto material que quedan en el MISMO plano. Si dos caras del mismo sentido coinciden (o están
// a una fracción de milímetro), la tarjeta gráfica no sabe cuál va delante y dibuja a trozos una y otra según el ángulo
// y la distancia: parpadeo de colores (z-fighting). Pasa en cuanto una pieza se apoya enrasada con otra: el pelo con la
// frente, la manga con el brazo, un cartel con el marco que lo rodea…
//
// Se arregla sobre la geometría ya hecha: de cada pareja de caras en conflicto se adelanta la que queda por fuera (si
// empatan, la del material que viene después en la lista, que es el de la pieza que se apoya encima) a lo largo de su
// normal hasta dejar `SEPARATION` entre las dos. Es un escalón de unos milímetros, invisible, y el parpadeo desaparece.
// Cada cara adelantada recibe vértices propios, así que no arrastra a las que comparten esquina con ella.
//
// Las primitivas son { positions, normals, indices, material } con posiciones en las unidades del modelo exportado.

/** Separación mínima que se deja entre dos caras que se solapan, en unidades del modelo (a escala 5 en el mapa, 1,5 cm) */
export const SEPARATION = 0.003

/** Una cara solapada con otra por menos de esto (en unidades²) es una mota que no se llega a ver */
const MIN_OVERLAP = 1e-7
/** Tolerancia de comparación al reducir la separación (evita adelantar caras que ya cumplen por un redondeo de float) */
const SLACK = 1e-5

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Dos ejes perpendiculares a `n` (con u × w = n: los triángulos de normal `n` salen en sentido antihorario) */
function planeBasis(n) {
  const helper = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  const u = cross(n, helper)
  const len = Math.hypot(...u)
  const unit = u.map((x) => x / len)
  return [unit, cross(n, unit)]
}

const signedArea = (poly) => poly.reduce((sum, p, i) => { const q = poly[(i + 1) % poly.length]; return sum + p[0] * q[1] - q[0] * p[1] }, 0) / 2
const counterClockwise = (poly) => (signedArea(poly) >= 0 ? poly : [...poly].reverse())

/** Intersección de dos polígonos convexos en 2D (Sutherland-Hodgman) */
function clip(subject, clipper) {
  const inside = (p, a, c) => (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]) >= 0
  const intersect = (p, q, a, c) => {
    const d1 = [q[0] - p[0], q[1] - p[1]]
    const d2 = [c[0] - a[0], c[1] - a[1]]
    const t = ((a[0] - p[0]) * d2[1] - (a[1] - p[1]) * d2[0]) / (d1[0] * d2[1] - d1[1] * d2[0])
    return [p[0] + d1[0] * t, p[1] + d1[1] * t]
  }
  let out = subject
  for (let i = 0; i < clipper.length && out.length; i++) {
    const a = clipper[i]
    const c = clipper[(i + 1) % clipper.length]
    const input = out
    out = []
    for (let j = 0; j < input.length; j++) {
      const p = input[j]
      const q = input[(j + 1) % input.length]
      if (inside(q, a, c)) {
        if (!inside(p, a, c)) out.push(intersect(p, q, a, c))
        out.push(q)
      } else if (inside(p, a, c)) {
        out.push(intersect(p, q, a, c))
      }
    }
  }
  return out
}

/** Área en la que se solapan dos triángulos casi coplanares, proyectados sobre el plano del primero */
function overlapArea(a, b) {
  const [u, w] = planeBasis(a.n)
  const flat = (t) => counterClockwise(t.v.map((p) => [dot(p, u), dot(p, w)]))
  const poly = clip(flat(a), flat(b))
  return poly.length < 3 ? 0 : Math.abs(signedArea(poly))
}

const vertexKey = (p) => p.map((x) => Math.round(x * 1e6)).join(',')

/**
 * Devuelve { primitives, moved, pairs }: las primitivas ya separadas (las que no cambian se devuelven tal cual),
 * cuántas caras se han adelantado y cuántas parejas de caras de distinto material estaban en conflicto.
 */
export function separateCoplanar(primitives, sep = SEPARATION) {
  // 1. Triángulos con su normal y su plano
  const tris = []
  primitives.forEach((p, prim) => {
    for (let k = 0; k < p.indices.length; k += 3) {
      const v = [0, 1, 2].map((j) => { const i = p.indices[k + j] * 3; return [p.positions[i], p.positions[i + 1], p.positions[i + 2]] })
      const c = cross(sub(v[1], v[0]), sub(v[2], v[0]))
      const len = Math.hypot(...c)
      if (len < 1e-12) continue
      const n = c.map((x) => x / len)
      const box = [0, 1, 2].map((a) => [Math.min(v[0][a], v[1][a], v[2][a]), Math.max(v[0][a], v[1][a], v[2][a])])
      tris.push({ prim, k, v, n, d: dot(n, v[0]), box, face: -1 })
    }
  })

  // 2. Caras: triángulos de una misma primitiva que comparten arista y plano (un cuadrilátero son dos triángulos)
  const parent = tris.map((_, i) => i)
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i] } return i }
  const edges = new Map()
  tris.forEach((t, i) => {
    const keys = t.v.map(vertexKey)
    for (let e = 0; e < 3; e++) {
      const [a, b] = [keys[e], keys[(e + 1) % 3]]
      const id = a < b ? `${t.prim}|${a}|${b}` : `${t.prim}|${b}|${a}`
      const other = edges.get(id)
      if (other === undefined) edges.set(id, i)
      else if (dot(tris[other].n, t.n) > 0.99999 && Math.abs(tris[other].d - t.d) < 1e-5) parent[find(i)] = find(other)
    }
  })
  const faces = []
  const faceOfRoot = new Map()
  tris.forEach((t, i) => {
    const root = find(i)
    if (!faceOfRoot.has(root)) { faceOfRoot.set(root, faces.length); faces.push({ prim: t.prim, n: t.n, d: t.d, tris: [] }) }
    t.face = faceOfRoot.get(root)
    faces[t.face].tris.push(t)
  })

  // 3. Parejas de caras de distinto material, del mismo sentido, casi en el mismo plano y que se pisan. Se buscan con margen
  //    (varias separaciones) por si al adelantar una cae encima de una tercera.
  const conflicts = new Map()
  for (let i = 0; i < tris.length; i++) {
    for (let j = i + 1; j < tris.length; j++) {
      const a = tris[i]
      const b = tris[j]
      if (a.prim === b.prim || a.face === b.face) continue
      if (dot(a.n, b.n) < 0.99995) continue
      const window = 4 * sep
      if (Math.abs(dot(a.n, b.v[0]) - a.d) >= window) continue
      // Cajas que no se tocan ni dejando el margen de separación entre los planos: no pueden pisarse
      if ([0, 1, 2].some((x) => a.box[x][1] < b.box[x][0] - window || b.box[x][1] < a.box[x][0] - window)) continue
      if (overlapArea(a, b) < MIN_OVERLAP) continue
      conflicts.set(a.face < b.face ? `${a.face},${b.face}` : `${b.face},${a.face}`, a.face < b.face ? [a.face, b.face] : [b.face, a.face])
    }
  }
  const gapOf = (shift, [fa, fb]) => faces[fb].d + shift[fb] - (faces[fa].d + shift[fa]) // > 0: la segunda queda por fuera
  const shift = new Array(faces.length).fill(0)
  const pairs = [...conflicts.values()].filter((pair) => Math.abs(gapOf(shift, pair)) < sep - SLACK).length

  // 4. Se adelanta la cara de fuera de cada pareja hasta dejar `sep`; se repite por si el empujón crea otro conflicto
  for (let pass = 0; pass < 32; pass++) {
    let changed = false
    for (const pair of conflicts.values()) {
      const gap = gapOf(shift, pair)
      if (Math.abs(gap) >= sep - SLACK) continue
      const [fa, fb] = pair
      const bOuter = gap > 1e-9 || (gap >= -1e-9 && faces[fb].prim > faces[fa].prim)
      if (bOuter) shift[fb] += sep - gap
      else shift[fa] += sep + gap
      changed = true
    }
    if (!changed) break
  }

  // 5. Las caras adelantadas pasan a tener vértices propios, movidos a lo largo de su normal
  const touched = new Set(faces.flatMap((f, i) => (shift[i] > 0 ? [f.prim] : [])))
  const out = primitives.map((p, prim) => {
    if (!touched.has(prim)) return p
    const positions = Array.from(p.positions)
    const normals = Array.from(p.normals)
    const indices = Array.from(p.indices)
    const copies = new Map()
    for (const t of tris) {
      if (t.prim !== prim || shift[t.face] <= 0) continue
      for (let j = 0; j < 3; j++) {
        const old = p.indices[t.k + j]
        const id = `${t.face}:${old}`
        let copy = copies.get(id)
        if (copy === undefined) {
          copy = positions.length / 3
          copies.set(id, copy)
          for (let a = 0; a < 3; a++) { positions.push(positions[old * 3 + a] + faces[t.face].n[a] * shift[t.face]); normals.push(normals[old * 3 + a]) }
        }
        indices[t.k + j] = copy
      }
    }
    // Se tiran los vértices que ya no usa nadie
    const remap = new Map()
    const result = { ...p, positions: [], normals: [], indices: [] }
    for (const old of indices) {
      let now = remap.get(old)
      if (now === undefined) {
        now = remap.size
        remap.set(old, now)
        for (let a = 0; a < 3; a++) { result.positions.push(positions[old * 3 + a]); result.normals.push(normals[old * 3 + a]) }
      }
      result.indices.push(now)
    }
    return result
  })
  return { primitives: out, moved: shift.filter((s) => s > 0).length, pairs }
}
