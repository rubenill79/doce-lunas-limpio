// Genera public/models/cinema.glb: la sala de cine del recuerdo 6 (Avatar en 3D el día de los tres meses). Visto desde la pantalla: tres
// filas de butacas rojas en grada, con la pareja en la butaca doble de la primera fila, los dos con gafas de 3D y ella con un ramo de
// rosas de Lego (el regalo; ver el texto del recuerdo en src/data/months.ts). Pared del fondo con la cabina del proyector y luces azules
// tipo Pandora, luces ámbar en los escalones y cartel verde de salida.
// Sin dependencias: escribe el glTF binario a mano (ver scripts/lib/glb.mjs).
//
// Uso:  node scripts/build-cinema-glb.mjs
//
// Se dibuja en METROS REALES (sala de 4,6 m de ancho y 3,4 de fondo) y se exporta a 1/5 (SCALE_FACTOR): los recuerdos se colocan a escala 5,
// que es el mínimo del editor, y así a escala 5 sale a tamaño real. La pareja es la de siempre (scripts/lib/couple.mjs), a tamaño real.
//
// Ejes del modelo: Y arriba, +X a la derecha viendo la sala de frente, la pareja mira a +Z (a la pantalla, que queda fuera del modelo, a
// donde está la cámara). Las filas suben hacia -Z. Origen: centro de la pareja, en el suelo de la primera fila (la losa tiene 6 cm).

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SEAT_TOP, UNIT_M, drawCouple } from './lib/couple.mjs'
import { Mesh, buildGlb, mat } from './lib/glb.mjs'

const OUT = fileURLToPath(new URL('../public/models/cinema.glb', import.meta.url))
const SCALE_FACTOR = 1 / 5

// --- Medidas (m) ---
const G = 0.06 // grosor de la losa del suelo
const HALF = 2.3 // la sala ocupa x ∈ [-2,3 ; 2,3]
const STEP = 0.2 // lo que sube cada fila
const PITCH = 1.15 // separación entre filas
const BACK_Z = -3.42 // z de la pared del fondo (cara de atrás)

/** Un material = una malla. Cada una dibuja en metros y se exporta con SCALE_FACTOR. */
const parts = {}
const part = (name, color, rough = 0.8, emissive) => {
  parts[name] = { mesh: new Mesh(SCALE_FACTOR), material: mat(name, color, rough, emissive) }
  return parts[name].mesh
}

const carpet = part('moqueta', [0.17, 0.12, 0.27], 0.95)
const wall = part('pared', [0.1, 0.13, 0.22], 0.9)
const seatRed = part('butaca-roja', [0.48, 0.08, 0.14], 0.85)
const seatDark = part('butaca-oscura', [0.3, 0.05, 0.1], 0.9)
const blueLight = part('luz-azul', [0.2, 0.7, 0.78], 0.4, [0.1, 0.5, 0.6])
const amberLight = part('luz-ambar', [1, 0.7, 0.3], 0.4, [0.8, 0.5, 0.15])
const exitLight = part('salida', [0.1, 0.8, 0.4], 0.4, [0.05, 0.6, 0.25])
const booth = part('cabina', [0.05, 0.05, 0.07], 0.6)
const boothLight = part('ventana-proyector', [1, 0.95, 0.77], 0.4, [0.8, 0.75, 0.5])
const legoRed = part('lego-rojo', [0.76, 0.07, 0.12], 0.45)
const legoPink = part('lego-rosa', [0.93, 0.49, 0.57], 0.45)
const legoGreen = part('lego-verde', [0.18, 0.49, 0.2], 0.5)
const ribbon = part('lazo', [0.96, 0.91, 0.85], 0.6)

// --- Suelo y gradas: una losa y una plataforma más alta por cada fila de atrás ---
const rowBackZ = (r) => -0.82 - PITCH * r // z de la cara de atrás del respaldo de la fila r
const rowBase = (r) => G + STEP * r // altura del suelo de la fila r
carpet.box(-HALF - 0.1, HALF + 0.1, 0, G, BACK_Z, 0.6)
for (const r of [1, 2]) {
  carpet.box(-HALF, HALF, G, rowBase(r), rowBackZ(r) - 0.15, rowBackZ(r - 1) - 0.15)
  // Luces ámbar en el frente de cada escalón, en los dos pasillos laterales
  for (const [x0, x1] of [[2.06, 2.26], [-2.26, -2.06]]) amberLight.box(x0, x1, rowBase(r) - 0.09, rowBase(r) - 0.06, rowBackZ(r - 1) - 0.15, rowBackZ(r - 1) - 0.138)
}

// --- Butacas: respaldo, asiento sobre un pedestal y reposabrazos entre una y otra ---
/** Butaca (o butaca doble) entre x0 y x1 en la fila r. La cara superior del asiento queda a 0,472 m del suelo, la misma que la de la pareja. */
function seat(x0, x1, r) {
  const base = rowBase(r)
  const bz = rowBackZ(r)
  seatRed.box(x0, x1, base + 0.32, base + 1.02, bz, bz + 0.14) // respaldo
  seatRed.box(x0, x1, base + 0.32, base + SEAT_TOP * UNIT_M, bz + 0.14, bz + 0.14 + 0.644) // asiento
  seatDark.box(x0 + 0.08, x1 - 0.08, base, base + 0.32, bz + 0.2, bz + 0.6) // pedestal
}
function armrest(x, r) {
  const base = rowBase(r)
  const bz = rowBackZ(r)
  seatDark.box(x - 0.04, x + 0.04, base + 0.32, base + 0.64, bz + 0.14, bz + 0.7)
}
// Primera fila: la butaca doble de la pareja en el centro y dos sencillas a cada lado
seat(-0.66, 0.66, 0)
for (const side of [-1, 1]) {
  const mirror = (a, b) => (side < 0 ? [-b, -a] : [a, b])
  for (let i = 0; i < 2; i++) seat(...mirror(0.74 + i * 0.64, 1.3 + i * 0.64), 0)
  for (let i = 0; i < 3; i++) armrest(side * (0.7 + i * 0.64), 0)
}
// Filas de atrás, vacías: seis butacas sencillas con sus reposabrazos
for (const r of [1, 2]) {
  for (let i = 0; i < 6; i++) seat(-1.88 + i * 0.64, -1.32 + i * 0.64, r)
  for (let i = 0; i < 7; i++) armrest(-1.92 + i * 0.64, r)
}

// --- Paredes: la del fondo con la cabina del proyector, luces azules y el cartel de salida; las laterales con apliques ---
wall.box(-HALF - 0.1, HALF + 0.1, 0, 3.2, BACK_Z, BACK_Z + 0.07)
for (const side of [-1, 1]) {
  wall.box(side < 0 ? -HALF - 0.1 : HALF, side < 0 ? -HALF : HALF + 0.1, 0, 1.5, BACK_Z, 0.6) // más bajas que la del fondo, para que la sala se vea desde cualquier lado
  for (const z of [-2.7, -1.6, -0.5]) blueLight.box(side < 0 ? -HALF : HALF - 0.08, side < 0 ? -HALF + 0.08 : HALF, 0.95, 1.3, z - 0.05, z + 0.05)
}
for (const x of [-1.6, -0.8, 0.8, 1.6]) blueLight.box(x - 0.06, x + 0.06, 0.9, 2.6, BACK_Z + 0.07, BACK_Z + 0.09)
booth.box(-0.3, 0.3, 2.45, 3.05, BACK_Z + 0.07, BACK_Z + 0.12)
boothLight.box(-0.24, 0.24, 2.51, 2.99, BACK_Z + 0.12, BACK_Z + 0.135)
booth.box(1.88, 2.28, 2.55, 2.82, BACK_Z + 0.07, BACK_Z + 0.11)
exitLight.box(1.92, 2.24, 2.58, 2.79, BACK_Z + 0.11, BACK_Z + 0.125)

// --- La pareja, en la butaca doble: mismas medidas que en el banco y la parada, con gafas de 3D ---
// COUPLE_X pone el centro de la pareja en x = 0 (él en -0,2 y ella en +0,2); COUPLE_Z es el z del origen de la pareja, con el respaldo detrás de su brazo.
const COUPLE_X = 0.024
const COUPLE_Z = -0.42
const couple = drawCouple({ k: UNIT_M * SCALE_FACTOR, glasses3d: true, offset: [COUPLE_X * SCALE_FACTOR, G * SCALE_FACTOR, COUPLE_Z * SCALE_FACTOR] })

// --- El ramo de rosas de Lego, en el regazo de ella (a la derecha, a x ≈ 0,2): cinco rosas hechas de bloques con su pivote en la base ---
// Cada rosa: tallo verde, tres capas de pétalos que se ensanchan y un taquito (el «stud») encima, todo girado junto sobre la base del tallo.
const BX = 0.31
const BY = G + (SEAT_TOP + 0.075) * UNIT_M // la parte alta de los muslos
const BZ = -0.2
const roses = [
  [-14, 0.28, -0.01, legoRed],
  [-7, 0.31, 0.015, legoPink],
  [0, 0.3, -0.015, legoRed],
  [7, 0.32, 0.01, legoPink],
  [14, 0.27, 0.02, legoRed],
]
for (const [deg, len, dz, color] of roses) {
  const turns = [[[BX, BY], deg]]
  const z = BZ + dz
  legoGreen.tiltedBox(BX - 0.007, BX + 0.007, BY, BY + len, z - 0.007, z + 0.007, turns) // tallo
  color.tiltedBox(BX - 0.03, BX + 0.03, BY + len - 0.01, BY + len + 0.02, z - 0.03, z + 0.03, turns) // capas de pétalos
  color.tiltedBox(BX - 0.04, BX + 0.04, BY + len + 0.02, BY + len + 0.05, z - 0.04, z + 0.04, turns)
  color.tiltedBox(BX - 0.028, BX + 0.028, BY + len + 0.05, BY + len + 0.07, z - 0.028, z + 0.028, turns)
  color.tiltedBox(BX - 0.011, BX + 0.011, BY + len + 0.07, BY + len + 0.08, z - 0.011, z + 0.011, turns) // stud
}
for (const [dy, deg, side] of [[0.1, 38, 1], [0.15, -38, -1], [0.2, 38, 1]]) {
  legoGreen.tiltedBox(BX + (side > 0 ? 0.008 : -0.05), BX + (side > 0 ? 0.05 : -0.008), BY + dy, BY + dy + 0.014, BZ - 0.014, BZ + 0.014, [[[BX, BY + dy], deg]]) // hojas
}
ribbon.box(BX - 0.05, BX + 0.05, BY + 0.045, BY + 0.085, BZ - 0.03, BZ + 0.03) // lazo que ata los tallos
ribbon.box(BX - 0.03, BX - 0.01, BY + 0.03, BY + 0.045, BZ + 0.03, BZ + 0.045) // los dos cabos
ribbon.box(BX + 0.01, BX + 0.03, BY + 0.03, BY + 0.045, BZ + 0.03, BZ + 0.045)

const meshes = [...Object.values(parts).map((p) => p.mesh), ...couple.meshes]
const materials = [...Object.values(parts).map((p) => p.material), ...couple.materials]
const glb = buildGlb('cine', meshes, materials, 'doce-recuerdos build-cinema-glb')
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, glb)
const triangles = meshes.reduce((sum, m) => sum + m.indices.length / 3, 0)
console.log(`cinema.glb ${glb.length} bytes, ${triangles} triángulos → ${OUT}`)
