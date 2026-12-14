// Genera public/models/hotel-room.glb: una habitación de hotel (recuerdo 9, la noche de San Valentín) abierta por delante y sin techo,
// como una casa de muñecas: cama de matrimonio con cabecero burdeos, la pareja dormida y abrazada, mesillas con lámparas, banqueta a los
// pies, una ventana de noche con cortinas y un corazón de píxeles luminoso sobre el cabecero.
// Sin dependencias: escribe el glTF binario a mano (ver scripts/lib/glb.mjs).
//
// Uso:  node scripts/build-hotel-glb.mjs
//
// Se dibuja en METROS REALES (3,4 × 3,2 m) y se exporta a 1/5 (SCALE_FACTOR): los recuerdos se colocan a escala 5, que es el mínimo del
// editor, y así a escala 5 la habitación sale a tamaño real. Sin techo a propósito: con la cámara inclinada (62°) un techo taparía la cama.
//
// Ejes del modelo: Y arriba, +X a la derecha viendo la habitación de frente, el frente abierto mira a +Z. Origen: centro de la pared del fondo
// a ras del suelo (la cara exterior de esa pared es z = 0), igual que la habitación del recuerdo 3. Con el giro 0 el frente mira al sur.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { drawLyingCouple } from './lib/couple-lying.mjs'
import { Mesh, buildGlb, mat } from './lib/glb.mjs'

const OUT = fileURLToPath(new URL('../public/models/hotel-room.glb', import.meta.url))

const SCALE_FACTOR = 1 / 5

// --- Medidas (m) ---
const W = 3.4 // ancho: x ∈ [-1,7, 1,7]
const D = 3.2 // fondo: z ∈ [0, 3,2]
const H = 2.4 // alto de las paredes
const T = 0.12 // grosor de las paredes
const X = W / 2
const IN = X - T // cara interior de las paredes laterales
const Z0 = T // cara interior de la pared del fondo

// Cama de matrimonio (1,6 × 2 m) con el cabecero contra la pared del fondo
const BED = { x0: -0.8, x1: 0.8, z0: Z0 + 0.12, z1: Z0 + 0.12 + 2.0 }
const MATTRESS_TOP = 0.52
const DUVET_TOP = MATTRESS_TOP + 0.08

/** Un material = una malla. Cada una dibuja en metros y se exporta con SCALE_FACTOR. */
const parts = {}
const part = (name, color, rough = 0.8, emissive) => {
  parts[name] = { mesh: new Mesh(SCALE_FACTOR), material: mat(name, color, rough, emissive) }
  return parts[name].mesh
}

const walls = part('paredes', [0.9, 0.86, 0.78])
const floor = part('suelo', [0.5, 0.34, 0.22], 0.6)
const trim = part('marco', [0.96, 0.95, 0.92], 0.6)
const wine = part('burdeos', [0.5, 0.1, 0.18], 0.9)
const wineShade = part('burdeos-sombra', [0.38, 0.07, 0.13], 0.9)
const frame = part('somier', [0.22, 0.17, 0.15], 0.7)
const linen = part('sabana', [0.96, 0.96, 0.94], 0.95)
const duvet = part('nordico', [0.9, 0.89, 0.86], 0.95)
const wood = part('madera', [0.45, 0.3, 0.2], 0.7)
const gold = part('dorado', [0.85, 0.65, 0.25], 0.35)
const shade = part('pantalla', [0.98, 0.88, 0.65], 0.6, [0.9, 0.7, 0.35])
const heart = part('corazon', [1, 0.3, 0.4], 0.5, [0.95, 0.15, 0.3])
const night = part('cristal', [0.1, 0.14, 0.3], 0.2, [0.05, 0.08, 0.2])
const curtain = part('cortina', [0.85, 0.78, 0.66], 0.95)
const curtainShade = part('cortina-sombra', [0.74, 0.66, 0.54], 0.95)
const taupe = part('banqueta', [0.6, 0.52, 0.46], 0.9)
const vase = part('jarron', [0.8, 0.85, 0.88], 0.3)
const rose = part('rosa', [0.8, 0.1, 0.15], 0.8)
const stem = part('tallo', [0.2, 0.5, 0.25], 0.8)

/** Cilindro vertical de `n` lados (n par): los lados son cuadriláteros y las tapas se parten en abanico. */
function cyl(mesh, cx, cz, r, y0, y1, n = 10) {
  const ring = (y) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), y, cz + r * Math.sin((i / n) * Math.PI * 2)])
  const points = [...ring(y0), ...ring(y1)]
  const faces = []
  for (let i = 0; i < n; i++) faces.push([i, (i + 1) % n, n + ((i + 1) % n), n + i])
  for (const base of [0, n]) for (let k = 1; k < n - 1; k += 2) faces.push([base, base + k, base + k + 1, base + k + 2])
  mesh.solid(points, faces)
}

// --- Cascarón: suelo con borde, paredes del fondo y laterales (sin techo) y zócalo ---
floor.box(-X - 0.1, X + 0.1, -0.16, 0, 0, D + 0.1)
trim.box(-X - 0.1, X + 0.1, -0.16, 0.06, D, D + 0.1) // borde del suelo
walls.box(-X, X, 0, H, 0, T)
walls.box(-X, -IN, 0, H, 0, D)
walls.box(IN, X, 0, H, 0, D)
trim.box(-IN, IN, 0, 0.09, Z0, Z0 + 0.015) // zócalo del fondo
trim.box(-IN, -IN + 0.015, 0, 0.09, Z0, D)
trim.box(IN - 0.015, IN, 0, 0.09, Z0, D)

// --- Cama: somier oscuro, colchón, cabecero tapizado burdeos, almohadas y nórdico doblado ---
{
  const { x0, x1, z0, z1 } = BED
  frame.box(x0 - 0.02, x1 + 0.02, 0.08, 0.3, z0 - 0.02, z1 + 0.02)
  for (const [px, pz] of [[x0, z0], [x1 - 0.06, z0], [x0, z1 - 0.06], [x1 - 0.06, z1 - 0.06]]) frame.box(px, px + 0.06, 0, 0.08, pz, pz + 0.06) // patas
  linen.box(x0, x1, 0.3, MATTRESS_TOP, z0, z1) // colchón con sábana
  // cabecero: panel tapizado con tiras verticales
  wine.box(-0.97, 0.97, 0.22, 1.2, Z0, Z0 + 0.12)
  const strips = 10
  const sw = 1.94 / strips
  for (let i = 0; i < strips; i++) (i % 2 ? wineShade : wine).box(-0.97 + i * sw, -0.97 + (i + 1) * sw, 0.3, 1.14, Z0 + 0.12, Z0 + 0.14)
  // una almohada por persona
  for (const cx of [-0.3, 0.3]) linen.box(cx - 0.29, cx + 0.29, MATTRESS_TOP, MATTRESS_TOP + 0.14, z0 + 0.04, z0 + 0.44)
  // nórdico: caído por los lados y los pies, con un dobladillo blanco a la altura del pecho y un camino burdeos a los pies
  const FOLD = z0 + 0.5 // z donde empieza el nórdico (a la altura del pecho)
  duvet.box(x0 - 0.1, x1 + 0.1, 0.2, DUVET_TOP, FOLD + 0.18, z1 + 0.05)
  linen.box(x0 - 0.1, x1 + 0.1, 0.2, DUVET_TOP + 0.03, FOLD, FOLD + 0.18) // dobladillo
  // bultos de los dos cuerpos bajo el nórdico: pecho y caderas juntos, y las piernas
  duvet.box(-0.5, 0.5, DUVET_TOP - 0.01, DUVET_TOP + 0.12, FOLD + 0.18, FOLD + 0.95)
  for (const cx of [-0.24, 0.24]) duvet.box(cx - 0.2, cx + 0.2, DUVET_TOP - 0.01, DUVET_TOP + 0.08, FOLD + 0.95, z1 - 0.1)
  wine.box(x0 - 0.1, x1 + 0.1, DUVET_TOP + 0.082, DUVET_TOP + 0.092, z1 - 0.55, z1 - 0.2) // camino de cama (sobre los bultos de las piernas)
  wine.box(x0 - 0.1, x0 - 0.09, 0.2, DUVET_TOP, z1 - 0.55, z1 - 0.2)
  wine.box(x1 + 0.09, x1 + 0.1, 0.2, DUVET_TOP, z1 - 0.55, z1 - 0.2)

  // La pareja: base del cuello sobre el colchón, pegada a las almohadas
  const couple = drawLyingCouple({ k: SCALE_FACTOR, top: MATTRESS_TOP, z: z0 + 0.42 })
  parts._couple = couple
}

// --- Corazón de píxeles luminoso sobre el cabecero ---
{
  const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']
  const CELL = 0.1
  const left = (-HEART[0].length * CELL) / 2
  const topY = 2.05
  HEART.forEach((row, r) => {
    let c = 0
    while (c < row.length) {
      if (row[c] !== '#') { c++; continue }
      let end = c
      while (end < row.length && row[end] === '#') end++
      heart.box(left + c * CELL, left + end * CELL, topY - (r + 1) * CELL, topY - r * CELL, Z0, Z0 + 0.03)
      c = end
    }
  })
}

// --- Mesillas con lámpara; en la de ella, un jarroncito con una rosa ---
for (const side of [-1, 1]) {
  const [x0, x1] = side < 0 ? [-1.45, -1.0] : [1.0, 1.45]
  const cx = (x0 + x1) / 2
  const cz = Z0 + 0.22
  wood.box(x0, x1, 0.08, 0.5, Z0, Z0 + 0.42)
  for (const [px, pz] of [[x0, Z0], [x1 - 0.04, Z0], [x0, Z0 + 0.38], [x1 - 0.04, Z0 + 0.38]]) wood.box(px, px + 0.04, 0, 0.08, pz, pz + 0.04)
  gold.box(x0 + 0.01, x1 - 0.01, 0.2, 0.22, Z0 + 0.42, Z0 + 0.425) // tirador
  const lampX = side < 0 ? cx : cx - 0.1
  cyl(gold, lampX, cz, 0.05, 0.5, 0.52, 8)
  cyl(gold, lampX, cz, 0.012, 0.52, 0.72, 6)
  cyl(shade, lampX, cz, 0.13, 0.7, 0.98, 10)
  if (side > 0) {
    const vx = cx + 0.14
    cyl(vase, vx, cz + 0.05, 0.03, 0.5, 0.62, 6)
    cyl(stem, vx, cz + 0.05, 0.006, 0.62, 0.78, 4)
    rose.box(vx - 0.025, vx + 0.025, 0.78, 0.83, cz + 0.025, cz + 0.075)
  }
}

// --- Banqueta a los pies de la cama ---
taupe.box(-0.7, 0.7, 0.3, 0.46, BED.z1 + 0.22, BED.z1 + 0.62)
for (const x of [-0.66, 0.62]) for (const z of [BED.z1 + 0.25, BED.z1 + 0.56]) wood.box(x, x + 0.04, 0, 0.3, z, z + 0.04)

// --- Ventana de noche en la pared derecha, con cortinas ---
{
  const Z_A = 1.05
  const Z_B = 2.15
  // Distancias desde la cara interior de la pared derecha hacia dentro de la habitación → [x0, x1]
  const inward = (a, b) => [IN - b, IN - a]
  trim.box(...inward(0, 0.04), 0.85, 2.15, Z_A - 0.05, Z_B + 0.05)
  night.box(...inward(0.04, 0.055), 0.92, 2.08, Z_A, Z_B)
  trim.box(...inward(0.04, 0.065), 0.92, 2.08, (Z_A + Z_B) / 2 - 0.02, (Z_A + Z_B) / 2 + 0.02) // travesaño vertical
  trim.box(...inward(0.04, 0.065), 1.48, 1.52, Z_A, Z_B) // y horizontal
  trim.box(...inward(0.06, 0.16), 2.18, 2.22, Z_A - 0.3, Z_B + 0.3) // barra
  // cada cortina son tres franjas a distinta profundidad para que parezca que cae en pliegues
  for (const [z0, z1] of [[Z_A - 0.28, Z_A + 0.07], [Z_B - 0.07, Z_B + 0.28]]) {
    const strip = (z1 - z0) / 3
    for (let i = 0; i < 3; i++) (i === 1 ? curtainShade : curtain).box(...(i === 1 ? inward(0.06, 0.13) : inward(0.08, 0.15)), 0.1, 2.2, z0 + i * strip, z0 + (i + 1) * strip)
  }
}

const couple = parts._couple
delete parts._couple
const used = Object.values(parts).filter((p) => p.mesh.indices.length > 0)
const meshes = [...used.map((p) => p.mesh), ...couple.meshes]
const materials = [...used.map((p) => p.material), ...couple.materials]
const glb = buildGlb('habitacion-hotel', meshes, materials, 'doce-recuerdos build-hotel-glb')
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, glb)
const triangles = meshes.reduce((sum, m) => sum + m.indices.length / 3, 0)
console.log(`hotel-room.glb ${glb.length} bytes, ${triangles} triángulos, ${meshes.length} materiales → ${OUT}`)
