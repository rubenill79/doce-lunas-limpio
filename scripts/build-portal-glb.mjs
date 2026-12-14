// Genera public/models/portal.glb: el recuerdo 10 (Sevilla): el portal del apartamento donde se quedaron, con la pareja delante, recién llegada del
// tren, con sus dos maletas y los billetes en alto (ver el texto del recuerdo en src/data/months.ts). Sin dependencias: escribe el glTF binario a mano
// (ver scripts/lib/glb.mjs).
//
// Uso:  node scripts/build-portal-glb.mjs
//
// Es una fachada sevillana inventada (no es la del apartamento real, que no conocemos): paredes de cal, zócalo de almagre y recercados de albero,
// portal de madera con montera de hierro y llamador, ventana con reja, dos balcones con persianas y macetas, azulejos y un farol, y azotea con pretil.
// Se dibuja en METROS REALES y se exporta a 2/5 (SCALE_FACTOR): los recuerdos se colocan a escala 5, que es el mínimo del editor, y así a escala 5 sale
// el doble de grande que lo real (la pareja mide 3,6 m), para que se les vea la cara y los billetes desde el mapa.
//
// Ejes del modelo: Y arriba, +X a la derecha viendo la fachada de frente, que mira a +Z (al sur con el giro 0). La pareja está delante, en z = COUPLE_Z.
// Origen: el centro de la fachada, en el suelo (la losa de la acera tiene 8 cm de grosor).

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { drawStandingFront } from './lib/couple-front.mjs'
import { Mesh, buildGlb, mat } from './lib/glb.mjs'

const OUT = fileURLToPath(new URL('../public/models/portal.glb', import.meta.url))
const SCALE_FACTOR = 2 / 5

// --- Medidas (m) ---
const G = 0.08 // grosor de la losa: el suelo queda a esta altura
const W = 6.4 // ancho de la fachada: x ∈ [-W/2, W/2]
const D = 3.2 // fondo del edificio
const T = 0.35 // grosor de la hoja de fachada, donde se abren los huecos
const HT = G + 6.1 // altura de la cornisa
const DOOR_X = -1.9 // centro del portal
const WIN_X = 1.9 // centro de la ventana con reja
const COUPLE_Z = 1.55
const COUPLE_X = 0.0

/** Un material = una malla. Cada una dibuja en metros y se exporta con SCALE_FACTOR. */
const parts = {}
const part = (name, color, rough = 0.8, emissive) => {
  parts[name] = { mesh: new Mesh(SCALE_FACTOR), material: mat(name, color, rough, emissive) }
  return parts[name].mesh
}

const pavement = part('acera', [0.6, 0.59, 0.56], 0.95)
const stone = part('piedra', [0.74, 0.71, 0.66], 0.9)
const wall = part('cal', [0.94, 0.92, 0.86], 0.9)
const cornice = part('cornisa', [0.97, 0.95, 0.9], 0.85)
const almagre = part('almagre', [0.6, 0.24, 0.17], 0.85)
const albero = part('albero', [0.88, 0.66, 0.3], 0.85)
const wood = part('madera', [0.3, 0.17, 0.09], 0.7)
const woodLight = part('madera-clara', [0.43, 0.26, 0.13], 0.7)
const brass = part('laton', [0.86, 0.66, 0.26], 0.35)
const iron = part('forja', [0.08, 0.08, 0.09], 0.5)
const glass = part('cristal', [0.62, 0.78, 0.84], 0.15, [0.5, 0.38, 0.14]) // la luz de dentro, cálida
const lamp = part('farol', [1, 0.9, 0.6], 0.4, [0.9, 0.75, 0.4])
const tile = part('teja', [0.7, 0.3, 0.18], 0.85)
const shutter = part('persiana', [0.13, 0.31, 0.21], 0.7)
const shutterLight = part('persiana-clara', [0.2, 0.42, 0.29], 0.7)
const tileBlue = part('azulejo-azul', [0.1, 0.28, 0.62], 0.25)
const tileWhite = part('azulejo-blanco', [0.95, 0.95, 0.92], 0.25)
const pot = part('maceta', [0.75, 0.38, 0.22], 0.85)
const leaves = part('hojas', [0.2, 0.45, 0.22], 0.9)
const flowerRed = part('flor-roja', [0.85, 0.15, 0.2], 0.8)
const flowerPink = part('flor-rosa', [0.95, 0.5, 0.6], 0.8)
const caseBlue = part('maleta-azul', [0.12, 0.22, 0.4], 0.5)
const caseBlueDark = part('maleta-azul-oscuro', [0.07, 0.13, 0.26], 0.5)
const casePink = part('maleta-rosa', [0.8, 0.3, 0.4], 0.5)
const casePinkDark = part('maleta-rosa-oscuro', [0.6, 0.2, 0.3], 0.5)
const chrome = part('cromo', [0.72, 0.72, 0.75], 0.25)
const rubber = part('ruedas', [0.05, 0.05, 0.06], 0.7)
const ticketWhite = part('billete', [0.97, 0.97, 0.95], 0.5)
const ticketLilac = part('billete-lila', [0.55, 0.3, 0.6], 0.5)
const ticketInk = part('billete-tinta', [0.1, 0.1, 0.12], 0.6)
const sticker = part('pegatina', [0.9, 0.2, 0.3], 0.5)

// --- Huecos de la fachada: [x0, x1, y0, y1] ---
const DOOR = { x0: DOOR_X - 0.7, x1: DOOR_X + 0.7, y0: G, y1: G + 3.0 } // portal con montera
const WINDOW = { x0: WIN_X - 0.7, x1: WIN_X + 0.7, y0: G + 0.8, y1: G + 2.6 } // ventana con reja
const BALCONY_DOORS = [DOOR_X, WIN_X].map((c) => ({ c, x0: c - 0.55, x1: c + 0.55, y0: G + 3.6, y1: G + 5.5 }))
const openings = [DOOR, WINDOW, ...BALCONY_DOORS]

/** Una pared de caja que deja libres los huecos: la parte llena de cada columna entre las aristas de los huecos. */
function wallWithOpenings(mesh, x0, x1, y0, y1, z0, z1) {
  const xs = [...new Set([x0, x1, ...openings.flatMap((o) => [o.x0, o.x1])])].sort((a, b) => a - b)
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i]
    const b = xs[i + 1]
    const cuts = openings.filter((o) => o.x0 <= a + 1e-9 && o.x1 >= b - 1e-9).map((o) => [o.y0, o.y1]).sort((p, q) => p[0] - q[0])
    let y = y0
    for (const [c0, c1] of cuts) {
      if (c0 > y) mesh.box(a, b, y, c0, z0, z1)
      y = Math.max(y, c1)
    }
    if (y < y1) mesh.box(a, b, y, y1, z0, z1)
  }
}

/** Recercado de un hueco: cuatro tiras que sobresalen de la fachada (la inferior solo en las ventanas, como alféizar). */
function surround(mesh, o, t, { sill = false, lintel = 0 } = {}) {
  const z1 = 0.05
  mesh.box(o.x0 - t, o.x0, o.y0, o.y1, 0, z1)
  mesh.box(o.x1, o.x1 + t, o.y0, o.y1, 0, z1)
  mesh.box(o.x0 - t, o.x1 + t, o.y1, o.y1 + t, 0, z1 + lintel)
  if (sill) mesh.box(o.x0 - t - 0.05, o.x1 + t + 0.05, o.y0 - 0.08, o.y0, 0, z1 + 0.1)
}

// --- Suelo: acera bajo todo el edificio y delante, con un escalón en el portal ---
pavement.box(-W / 2 - 1.4, W / 2 + 1.4, 0, G, -D, 3.6)
stone.box(DOOR.x0 - 0.15, DOOR.x1 + 0.15, G, G + 0.1, 0, 0.4)

// --- Cuerpo del edificio y hoja de fachada con los huecos ---
wall.box(-W / 2, W / 2, G, HT, -D, -T)
wallWithOpenings(wall, -W / 2, W / 2, G, HT, -T, 0)

// Zócalo de almagre (menos en el portal), pilastras de esquina de albero y friso bajo la cornisa
for (const [x0, x1] of [[-W / 2, DOOR.x0 - 0.18], [DOOR.x1 + 0.18, W / 2]]) almagre.box(x0, x1, G, G + 0.55, 0, 0.03)
for (const side of [-1, 1]) albero.box(side < 0 ? -W / 2 : W / 2 - 0.22, side < 0 ? -W / 2 + 0.22 : W / 2, G + 0.55, HT - 0.3, 0, 0.03)
albero.box(-W / 2, W / 2, HT - 0.48, HT - 0.32, 0, 0.04)

// --- Cornisa, pretil y azotea ---
cornice.box(-W / 2 - 0.12, W / 2 + 0.12, HT - 0.3, HT, -T, 0.14)
for (const [x0, x1, z0, z1] of [[-W / 2, W / 2, -T, 0], [-W / 2, -W / 2 + 0.3, -D, -T], [W / 2 - 0.3, W / 2, -D, -T], [-W / 2, W / 2, -D, -D + 0.3]]) {
  wall.box(x0, x1, HT, HT + 0.45, z0, z1)
  tile.box(x0 - (x0 === -W / 2 ? 0.06 : 0), x1 + (x1 === W / 2 ? 0.06 : 0), HT + 0.45, HT + 0.53, z0 - (z0 === -D || z0 === -T ? 0.06 : 0), z1 + (z1 === 0 || z1 === -D + 0.3 ? 0.06 : 0))
}

// --- Portal: recercado de albero, dos hojas de madera con cuarterones, montera de hierro, llamador y tirador ---
surround(albero, DOOR, 0.18, { lintel: 0.08 })
const leafZ = [-0.2, -0.14]
const DOOR_LEAF_TOP = G + 2.45
for (const [x0, x1] of [[DOOR.x0, DOOR_X - 0.005], [DOOR_X + 0.005, DOOR.x1]]) {
  wood.box(x0, x1, G, DOOR_LEAF_TOP, ...leafZ)
  woodLight.box(x0 + 0.1, x1 - 0.1, G + 0.12, G + 1.2, leafZ[1], leafZ[1] + 0.025)
  woodLight.box(x0 + 0.1, x1 - 0.1, G + 1.35, G + 2.33, leafZ[1], leafZ[1] + 0.025)
}
iron.box(DOOR_X - 0.012, DOOR_X + 0.012, G, DOOR_LEAF_TOP, leafZ[1], leafZ[1] + 0.03) // la junta entre las dos hojas
wood.box(DOOR.x0, DOOR.x1, DOOR_LEAF_TOP, DOOR_LEAF_TOP + 0.06, ...leafZ) // dintel de las hojas
glass.box(DOOR.x0, DOOR.x1, DOOR_LEAF_TOP + 0.06, DOOR.y1, -0.2, -0.17) // montera de cristal, con la luz de dentro
for (let i = 0; i <= 10; i++) {
  const x = DOOR.x0 + 0.05 + (i * (DOOR.x1 - DOOR.x0 - 0.1)) / 10
  iron.box(x - 0.012, x + 0.012, DOOR_LEAF_TOP + 0.06, DOOR.y1, -0.1, -0.075)
}
iron.box(DOOR.x0, DOOR.x1, DOOR_LEAF_TOP + 0.25, DOOR_LEAF_TOP + 0.28, -0.11, -0.07)
// Llamador: un aro de latón con su base, en la hoja izquierda; tirador vertical en la derecha
brass.box(DOOR_X - 0.36, DOOR_X - 0.2, G + 1.31, G + 1.35, leafZ[1] + 0.025, leafZ[1] + 0.06)
brass.box(DOOR_X - 0.36, DOOR_X - 0.2, G + 1.55, G + 1.59, leafZ[1] + 0.025, leafZ[1] + 0.06)
brass.box(DOOR_X - 0.36, DOOR_X - 0.33, G + 1.31, G + 1.59, leafZ[1] + 0.025, leafZ[1] + 0.06)
brass.box(DOOR_X - 0.23, DOOR_X - 0.2, G + 1.31, G + 1.59, leafZ[1] + 0.025, leafZ[1] + 0.06)
brass.box(DOOR_X + 0.2, DOOR_X + 0.24, G + 1.0, G + 1.5, leafZ[1] + 0.025, leafZ[1] + 0.07)

// --- Ventana con reja y luz dentro ---
surround(albero, WINDOW, 0.14, { sill: true, lintel: 0.06 })
glass.box(WINDOW.x0, WINDOW.x1, WINDOW.y0, WINDOW.y1, -0.2, -0.17)
wood.box(WIN_X - 0.025, WIN_X + 0.025, WINDOW.y0, WINDOW.y1, -0.17, -0.12) // el parteluz
for (let i = 0; i <= 13; i++) {
  const x = WINDOW.x0 + 0.05 + (i * (WINDOW.x1 - WINDOW.x0 - 0.1)) / 13
  iron.box(x - 0.014, x + 0.014, WINDOW.y0 - 0.02, WINDOW.y1 + 0.02, 0.03, 0.058) // reja, un poco abombada hacia fuera
}
for (const y of [WINDOW.y0 + 0.02, (WINDOW.y0 + WINDOW.y1) / 2, WINDOW.y1 - 0.02]) iron.box(WINDOW.x0, WINDOW.x1, y - 0.02, y + 0.02, 0.02, 0.07)

// --- Balcones: puerta balconera con luz, persianas abiertas a los lados, losa con ménsulas y barandilla de forja con macetas ---
for (const o of BALCONY_DOORS) {
  const c = o.c
  surround(albero, o, 0.1, { lintel: 0.05 })
  glass.box(o.x0, o.x1, o.y0, o.y1, -0.2, -0.17)
  wood.box(c - 0.03, c + 0.03, o.y0, o.y1, -0.17, -0.12) // el parteluz
  wood.box(o.x0, o.x1, (o.y0 + o.y1) / 2 - 0.02, (o.y0 + o.y1) / 2 + 0.02, -0.17, -0.12)
  for (const side of [-1, 1]) {
    const [x0, x1] = side < 0 ? [c - 1.05, c - 0.65] : [c + 0.65, c + 1.05]
    shutter.box(x0, x1, o.y0, o.y1, 0, 0.035)
    for (let y = o.y0 + 0.06; y < o.y1 - 0.08; y += 0.1) shutterLight.box(x0 + 0.03, x1 - 0.03, y, y + 0.045, 0.035, 0.05)
  }
  // Losa y ménsulas
  albero.box(c - 1.15, c + 1.15, G + 3.4, G + 3.52, 0, 0.62)
  for (const dx of [-0.9, 0, 0.9]) albero.box(c + dx - 0.06, c + dx + 0.06, G + 3.12, G + 3.4, 0, 0.36)
  // Barandilla: barrotes cada 11 cm en el frente y 13 en los lados, pasamanos y larguero bajo
  const rail = G + 3.52
  for (let x = c - 1.1; x <= c + 1.1001; x += 0.11) iron.box(x - 0.012, x + 0.012, rail + 0.06, rail + 0.94, 0.585, 0.609)
  for (const x of [c - 1.1, c + 1.1]) for (let z = 0.06; z < 0.58; z += 0.13) iron.box(x - 0.012, x + 0.012, rail + 0.06, rail + 0.94, z - 0.012, z + 0.012)
  for (const y of [rail + 0.06, rail + 0.92]) {
    iron.box(c - 1.13, c + 1.13, y, y + 0.045, 0.57, 0.62)
    for (const x of [c - 1.1, c + 1.1]) iron.box(x - 0.025, x + 0.025, y, y + 0.045, 0.0, 0.62)
  }
  for (const x of [c - 1.1, c + 1.1]) iron.box(x - 0.03, x + 0.03, rail, rail + 0.97, 0.56, 0.62) // postes de esquina
  // Tres macetas colgadas por fuera de la barandilla, con geranios
  for (const [dx, bloom] of [[-0.6, flowerRed], [0, flowerPink], [0.6, flowerRed]]) {
    pot.box(c + dx - 0.13, c + dx + 0.13, rail + 0.5, rail + 0.76, 0.62, 0.86)
    leaves.box(c + dx - 0.14, c + dx + 0.14, rail + 0.76, rail + 0.9, 0.61, 0.87)
    for (const [fx, fz, fy] of [[-0.08, 0.7, 0.9], [0.06, 0.78, 0.93], [0.0, 0.66, 0.88], [0.09, 0.68, 0.9]]) bloom.box(c + dx + fx - 0.035, c + dx + fx + 0.035, rail + fy, rail + fy + 0.07, fz - 0.035, fz + 0.035)
    iron.box(c + dx - 0.14, c + dx + 0.14, rail + 0.5, rail + 0.53, 0.58, 0.62) // pletina que las sujeta
  }
}

// --- Azulejos: un panel grande entre los balcones, con un corazón azul, y una placa de número junto al portal ---
{
  const px = 0.1
  const heart = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...']
  const x0 = -(9 * px) / 2
  const y1 = G + 4.7
  tileWhite.box(x0, x0 + 9 * px, y1 - 8 * px, y1, 0, 0.02)
  heart.forEach((row, r) => {
    for (const run of row.matchAll(/X+/g)) tileBlue.box(x0 + (run.index + 1) * px, x0 + (run.index + 1 + run[0].length) * px, y1 - (r + 2) * px, y1 - (r + 1) * px, 0.02, 0.032)
  })
  tileBlue.box(x0 - 0.03, x0 + 9 * px + 0.03, y1 - 8 * px - 0.03, y1 - 8 * px, 0, 0.025) // marco azul
  tileBlue.box(x0 - 0.03, x0 + 9 * px + 0.03, y1, y1 + 0.03, 0, 0.025)
  tileBlue.box(x0 - 0.03, x0, y1 - 8 * px, y1, 0, 0.025)
  tileBlue.box(x0 + 9 * px, x0 + 9 * px + 0.03, y1 - 8 * px, y1, 0, 0.025)
  // Placa del número: 3 × 2 azulejos alternos
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) ((i + j) % 2 ? tileWhite : tileBlue).box(DOOR.x1 + 0.45 + i * 0.12, DOOR.x1 + 0.57 + i * 0.12, G + 1.9 + j * 0.12, G + 2.02 + j * 0.12, 0, 0.02)
}

// --- Farol de forja junto al portal: brazo, cuerpo con luz y tejadillo ---
{
  const x = DOOR.x1 + 0.9
  const y = G + 2.55
  iron.box(x - 0.015, x + 0.015, y + 0.28, y + 0.31, 0.0, 0.3)
  iron.box(x - 0.015, x + 0.015, y + 0.02, y + 0.31, 0.0, 0.03)
  iron.box(x - 0.1, x + 0.1, y - 0.02, y + 0.0, 0.2, 0.4)
  lamp.box(x - 0.08, x + 0.08, y + 0.0, y + 0.26, 0.22, 0.38)
  iron.box(x - 0.1, x + 0.1, y + 0.26, y + 0.29, 0.2, 0.4)
  iron.box(x - 0.05, x + 0.05, y + 0.29, y + 0.34, 0.25, 0.35)
  for (const [dx, dz] of [[-0.08, 0.22], [0.08, 0.22], [-0.08, 0.38], [0.08, 0.38]]) iron.box(x + dx - 0.01, x + dx + 0.01, y, y + 0.26, dz - 0.01, dz + 0.01)
}

// --- Maceta grande con geranios junto al portal ---
{
  const x = -W / 2 + 0.55
  pot.box(x - 0.2, x + 0.2, G, G + 0.4, 0.2, 0.6)
  pot.box(x - 0.23, x + 0.23, G + 0.4, G + 0.46, 0.17, 0.63)
  leaves.box(x - 0.24, x + 0.24, G + 0.46, G + 0.72, 0.16, 0.64)
  for (const [fx, fz, fy, bloom] of [[-0.14, 0.3, 0.7, flowerRed], [0.1, 0.5, 0.74, flowerPink], [0.0, 0.34, 0.78, flowerRed], [0.16, 0.28, 0.72, flowerPink], [-0.1, 0.52, 0.72, flowerRed]]) {
    bloom.box(x + fx - 0.05, x + fx + 0.05, G + fy, G + fy + 0.09, fz - 0.05, fz + 0.05)
  }
}

// --- La pareja, de frente, llegando con las maletas: ella levanta los billetes y él arrastra la suya ---
const couple = drawStandingFront({ k: SCALE_FACTOR, offset: [COUPLE_X * SCALE_FACTOR, G * SCALE_FACTOR, COUPLE_Z * SCALE_FACTOR] })
const at = (p) => [COUPLE_X + p[0], G + p[1], COUPLE_Z + p[2]] // un punto de la pareja, en el mundo del modelo (m)

/** Maleta de pie con ruedas, costillas, costura, asa de mano y, con `grip`, asa telescópica con su empuñadura a la altura de la mano. */
function suitcase(cx, cz, { w, d, h, body, trim, grip }) {
  const y0 = G + 0.09
  body.box(cx - w / 2, cx + w / 2, y0, y0 + h, cz - d / 2, cz + d / 2)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rubber.box(cx + sx * (w / 2 - 0.07) - 0.035, cx + sx * (w / 2 - 0.07) + 0.035, G, y0, cz + sz * (d / 2 - 0.05) - 0.03, cz + sz * (d / 2 - 0.05) + 0.03)
  for (const f of [-0.3, -0.1, 0.1, 0.3]) trim.box(cx + f * w - 0.012, cx + f * w + 0.012, y0 + 0.05, y0 + h - 0.05, cz + d / 2, cz + d / 2 + 0.014) // costillas del frente
  trim.box(cx - w / 2 - 0.004, cx + w / 2 + 0.004, y0 + h * 0.55 - 0.012, y0 + h * 0.55 + 0.012, cz - d / 2 - 0.004, cz + d / 2 + 0.004) // la costura de la cremallera
  chrome.box(cx - 0.07, cx + 0.07, y0 + h, y0 + h + 0.035, cz - 0.02, cz + 0.02) // asa de mano
  if (grip !== undefined) {
    for (const sx of [-1, 1]) chrome.box(cx + sx * (w / 2 - 0.1) - 0.012, cx + sx * (w / 2 - 0.1) + 0.012, y0 + h, grip, cz - 0.012, cz + 0.012)
    iron.box(cx - w / 2 + 0.07, cx + w / 2 - 0.07, grip - 0.03, grip + 0.03, cz - 0.035, cz + 0.035)
  }
}
const hisHand = at(couple.hands.maleta)
suitcase(hisHand[0], hisHand[2], { w: 0.46, d: 0.27, h: 0.72, body: caseBlue, trim: caseBlueDark, grip: hisHand[1] + 0.03 })
sticker.box(hisHand[0] - 0.14, hisHand[0] - 0.04, G + 0.4, G + 0.5, hisHand[2] + 0.135, hisHand[2] + 0.145) // una pegatina de corazón, a medias
sticker.box(hisHand[0] - 0.12, hisHand[0] - 0.06, G + 0.36, G + 0.4, hisHand[2] + 0.135, hisHand[2] + 0.145)
suitcase(0.26 + 0.62, COUPLE_Z + 0.02, { w: 0.4, d: 0.24, h: 0.55, body: casePink, trim: casePinkDark })

// Los billetes: dos tarjetas (la de atrás, lila) con un código QR de píxeles y unas líneas de texto. Van a la medida de la mano, pero más grandes que
// los de verdad para que se vean desde el mapa. Se sostienen por abajo y miran a +Z.
{
  const h = at(couple.hands.billetes)
  const tw = 0.44
  const th = 0.21
  const z = h[2] + 0.06
  const x0 = h[0] - tw / 2
  const y0 = h[1] - 0.03
  ticketLilac.box(x0 + 0.05, x0 + 0.05 + tw, y0 + 0.035, y0 + 0.035 + th, z - 0.012, z - 0.004)
  ticketWhite.box(x0, x0 + tw, y0, y0 + th, z, z + 0.008)
  ticketLilac.box(x0, x0 + tw, y0 + th - 0.04, y0 + th, z + 0.008, z + 0.012) // franja de la cabecera
  const qr = ['XXX.X', 'X.X.X', 'XXX.X', '..X..', 'X.XXX']
  const cell = 0.024
  qr.forEach((row, r) => {
    for (const run of row.matchAll(/X+/g)) ticketInk.box(x0 + 0.04 + run.index * cell, x0 + 0.04 + (run.index + run[0].length) * cell, y0 + th - 0.065 - (r + 1) * cell, y0 + th - 0.065 - r * cell, z + 0.008, z + 0.012)
  })
  for (const [i, len] of [[0, 0.22], [1, 0.16], [2, 0.2]]) ticketInk.box(x0 + 0.2, x0 + 0.2 + len, y0 + th - 0.085 - i * 0.04, y0 + th - 0.07 - i * 0.04, z + 0.008, z + 0.012)
}

const meshes = [...Object.values(parts).map((p) => p.mesh), ...couple.meshes]
const materials = [...Object.values(parts).map((p) => p.material), ...couple.materials]
const glb = buildGlb('portal-sevilla', meshes, materials, 'doce-recuerdos build-portal-glb')
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, glb)
const triangles = meshes.reduce((sum, m) => sum + m.indices.length / 3, 0)
console.log(`portal.glb ${glb.length} bytes, ${triangles} triángulos, ${materials.length} materiales → ${OUT}`)
