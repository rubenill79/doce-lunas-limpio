// Genera public/models/train-head.glb (cabeza de tren con morro) y public/models/train-car.glb (coche intermedio): las dos
// piezas con las que el viaje arma el tren (ver src/map/train.ts). Blanco perla con zócalo azul noche, línea dorada y ventanillas
// encendidas, como el resto de la paleta (nocturno cálido). Sin dependencias: escribe el glTF binario a mano (scripts/lib/glb.mjs).
//
// Uso:  node scripts/build-train-glb.mjs
//
// Ejes: Y arriba, +X a la derecha viendo el tren avanzar, el morro apunta a +Z (journey.ts calibra TRAIN_HEADING_OFFSET_DEG para eso).
// Origen: el centro de la caja de cada pieza, a ras de vía. Unidades de modelo ≈ metros de un tren de juguete: un coche mide 8 de
// largo y 1 de ancho (proporción de un AVE, 25 × 3 m), así que el tren se ve «fino» desde lejos. Si cambias las medidas, actualiza
// las constantes de src/map/train.ts (MODEL_NOSE, MODEL_SPACING): cada pieza lleva en cada extremo un fuelle de FUELLE metros y las
// piezas se colocan separadas 2·(medio coche + fuelle) para que los fuelles se toquen y el tren parezca continuo; en las curvas se
// abren, como en uno de verdad.
// La cola del tren es la misma cabeza girada 180°: el morro mira hacia atrás.

import { mkdirSync, writeFileSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Mesh, buildGlb, mat } from './lib/glb.mjs'

const OUT_HEAD = fileURLToPath(new URL('../public/models/train-head.glb', import.meta.url))
const OUT_CAR = fileURLToPath(new URL('../public/models/train-car.glb', import.meta.url))

// --- Medidas ---
const HALF = 4 // medio coche (la caja va de -4 a 4)
const FUELLE = 0.35
const NOSE_START = 3 // la cabeza tiene la caja de -4 a 3 y el morro de 3 a 5
const NOSE_TIP = 5
/** Mitad de la sección de la caja: peldaños [x, y] de abajo arriba; la izquierda es el espejo de la derecha. */
const BODY = [[0.5, 0.22], [0.5, 0.95], [0.45, 1.08], [0.3, 1.17]]
const BELLOWS = [[0.4, 0.28], [0.4, 1.0], [0.3, 1.1]]

/** Un material = una malla. */
const parts = (list) => Object.fromEntries(list.map(([name, color, rough, emissive]) => [name, { mesh: new Mesh(), material: mat(name, color, rough, emissive) }]))
const palette = [
  ['caja', [0.93, 0.93, 0.95], 0.5],
  ['zocalo', [0.13, 0.19, 0.4], 0.6],
  ['oro', [0.96, 0.74, 0.25], 0.4, [0.25, 0.17, 0.03]],
  ['ventanas', [0.98, 0.84, 0.5], 0.2, [0.6, 0.42, 0.14]],
  ['puertas', [0.58, 0.61, 0.68], 0.6],
  ['bajos', [0.14, 0.14, 0.16], 0.8],
  ['fuelle', [0.22, 0.23, 0.27], 0.9],
  ['techo', [0.66, 0.68, 0.72], 0.6],
  ['morro', [0.96, 0.74, 0.25], 0.35, [0.1, 0.07, 0.01]],
  ['cabina', [0.08, 0.1, 0.16], 0.1, [0.02, 0.04, 0.08]],
  ['luces', [1, 0.96, 0.8], 0.3, [1, 0.9, 0.55]],
]

/** Prisma cuya sección cambia de `rungs0` en z0 a `rungs1` en z1 (convexo). Con la misma sección es un prisma recto. */
function loft(mesh, z0, rungs0, z1, rungs1) {
  const n = rungs0.length
  const points = []
  for (const [z, rungs] of [[z0, rungs0], [z1, rungs1]]) for (const [x, y] of rungs) points.push([-x, y, z], [x, y, z])
  const B = 2 * n // índice del primer punto del anillo de z1
  const faces = []
  for (let k = 0; k < n - 1; k++) {
    const [l0, r0, l1, r1] = [2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 3]
    faces.push([l0, r0, r1, l1], [B + l0, B + r0, B + r1, B + l1]) // tapas
    faces.push([r0, r1, B + r1, B + r0], [l0, l1, B + l1, B + l0]) // costados
  }
  faces.push([0, 1, B + 1, B], [2 * n - 2, 2 * n - 1, B + 2 * n - 1, B + 2 * n - 2]) // suelo y techo
  mesh.solid(points, faces)
}

/** Caja pegada a la pared de un costado (sx = 1 derecha, -1 izquierda) que sobresale `t` de ella. */
function onSide(mesh, sx, y0, y1, z0, z1, t = 0.006, wall = 0.5) {
  mesh.box(Math.min(sx * wall, sx * (wall + t)), Math.max(sx * wall, sx * (wall + t)), y0, y1, z0, z1)
}

/** Lo que lleva cada coche a ambos lados: zócalo, línea dorada, puertas en los extremos y una hilera de ventanillas. */
function decorateSides(p, z0, z1, windowsFrom, windowCount) {
  for (const sx of [1, -1]) {
    onSide(p.zocalo.mesh, sx, 0.22, 0.5, z0, z1)
    onSide(p.oro.mesh, sx, 0.5, 0.56, z0, z1)
    for (let k = 0; k < windowCount; k++) onSide(p.ventanas.mesh, sx, 0.64, 0.9, windowsFrom + k * 0.9, windowsFrom + k * 0.9 + 0.7)
  }
}

/** Puertas dobles: una a cada lado del coche, cerca de cada extremo. */
function doors(p, zs) {
  for (const sx of [1, -1]) for (const z of zs) onSide(p.puertas.mesh, sx, 0.52, 0.95, z, z + 0.55, 0.008)
}

/** Bogies: bastidor oscuro y dos ruedas (un bloque a cada lado) bajo cada extremo. */
function bogies(p, zs) {
  for (const z of zs) {
    p.bajos.mesh.box(-0.4, 0.4, 0.1, 0.2, z - 0.7, z + 0.7)
    for (const sx of [1, -1]) p.bajos.mesh.box(Math.min(sx * 0.34, sx * 0.46), Math.max(sx * 0.34, sx * 0.46), 0, 0.17, z - 0.7, z + 0.7)
  }
}

/** Equipo del techo: tres cajas bajas. */
function roofGear(p, zs) {
  for (const z of zs) p.techo.mesh.box(-0.16, 0.16, 1.17, 1.22, z, z + 0.5)
}

/** Fuelles: tubos oscuros con la sección reducida; los de dos piezas vecinas se tocan en la mitad del hueco. */
function bellows(p) {
  loft(p.fuelle.mesh, HALF, BELLOWS, HALF + FUELLE, BELLOWS)
  loft(p.fuelle.mesh, -HALF - FUELLE, BELLOWS, -HALF, BELLOWS)
}

const finish = (p, name, out, generator) => {
  const list = Object.values(p)
  const glb = buildGlb(name, list.map((x) => x.mesh), list.map((x) => x.material), generator)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, glb)
  const triangles = list.reduce((sum, x) => sum + x.mesh.indices.length / 3, 0)
  console.log(`${basename(out)} ${glb.length} bytes, ${triangles} triángulos`)
}

// --- Coche intermedio: caja de -4 a 4, ventanillas entre las puertas ---
{
  const p = parts(palette)
  loft(p.caja.mesh, -HALF, BODY, HALF, BODY)
  decorateSides(p, -HALF, HALF, -3.15, 7)
  doors(p, [-3.8, 3.25])
  bogies(p, [-2.6, 2.6])
  roofGear(p, [-2.4, -0.25, 1.9])
  bellows(p)
  finish(p, 'tren-coche', OUT_CAR, 'doce-recuerdos build-train-glb')
}

// --- Cabeza: caja de -4 a 3 (fuelle por detrás) y morro de 3 a 5, con la cabina y los faros ---
{
  const p = parts(palette)
  loft(p.caja.mesh, -HALF, BODY, NOSE_START, BODY)
  // Morro: la misma sección encogida hacia un punto bajo, así el techo cae y el frente queda pequeño (frontal de bala)
  const S = 0.45
  const ANCHOR_Y = 0.4
  const front = BODY.map(([x, y]) => [x * S, ANCHOR_Y + (y - ANCHOR_Y) * S])
  loft(p.morro.mesh, NOSE_START, BODY, NOSE_TIP, front)

  decorateSides(p, -HALF, NOSE_START, -3.15, 5) // 5 ventanillas: de -3,15 a 1,15
  for (const sx of [1, -1]) onSide(p.ventanas.mesh, sx, 0.64, 0.9, 1.95, 2.75) // ventanilla de la cabina, un poco más larga
  doors(p, [-3.8])
  bogies(p, [-2.6, 2.1])
  roofGear(p, [-2.4, -0.25])
  loft(p.fuelle.mesh, -HALF - FUELLE, BELLOWS, -HALF, BELLOWS)

  // Parabrisas: un cuadrilátero oscuro sobre la cara de arriba del morro, levantado un poco para que no se funda con ella
  const [tx, ty] = BODY[BODY.length - 1] // techo de la caja
  const [fx, fy] = front[front.length - 1] // techo del frente del morro
  const along = (t) => ({ half: (tx + (fx - tx) * t) * 0.8, y: ty + (fy - ty) * t, z: NOSE_START + (NOSE_TIP - NOSE_START) * t })
  const [near, far] = [along(0.14), along(0.82)]
  const corners = [[-near.half, near.y, near.z], [near.half, near.y, near.z], [far.half, far.y, far.z], [-far.half, far.y, far.z]]
  const e1 = [corners[1][0] - corners[0][0], corners[1][1] - corners[0][1], corners[1][2] - corners[0][2]]
  const e2 = [corners[3][0] - corners[0][0], corners[3][1] - corners[0][1], corners[3][2] - corners[0][2]]
  let normal = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
  const length = Math.hypot(...normal)
  normal = normal.map((v) => (normal[1] < 0 ? -v : v) / length) // hacia arriba
  const lifted = corners.map((c) => c.map((v, i) => v + normal[i] * 0.012))
  // quad() saca la normal del orden de los puntos: si el orden da una normal hacia abajo, se invierte
  if (e1[2] * e2[0] - e1[0] * e2[2] > 0) p.cabina.mesh.quad(...lifted)
  else p.cabina.mesh.quad(lifted[3], lifted[2], lifted[1], lifted[0])
  // Frente: franja dorada de adorno y dos faros
  p.cabina.mesh.box(-0.16, 0.16, 0.62, 0.78, NOSE_TIP, NOSE_TIP + 0.012)
  for (const sx of [1, -1]) p.luces.mesh.box(Math.min(sx * 0.1, sx * 0.2), Math.max(sx * 0.1, sx * 0.2), 0.52, 0.58, NOSE_TIP, NOSE_TIP + 0.012)
  finish(p, 'tren-cabeza', OUT_HEAD, 'doce-recuerdos build-train-glb')
}
