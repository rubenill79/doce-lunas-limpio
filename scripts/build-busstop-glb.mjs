// Genera public/models/busstop.glb: una parada de autobús (marquesina con banco y cartel luminoso con un corazón,
// y el poste con el cartel azul del autobús) sobre una losa de acera, con la pareja sentada en el banco.
// Sin dependencias: escribe el glTF binario a mano (ver scripts/lib/glb.mjs).
//
// Uso:  node scripts/build-busstop-glb.mjs
//
// Se dibuja en METROS REALES (marquesina de 3,6 × 1,4 × 2,6 m, poste de 3,1 m) y se exporta a 1/5 (SCALE_FACTOR):
// los recuerdos se colocan a escala 5, que es el mínimo del editor, y así a escala 5 la parada sale a tamaño real.
//
// Ejes del modelo: Y arriba, +X a la derecha viendo la parada de frente, el frente abierto mira a +Z.
// Origen: centro de la marquesina, en el suelo (la losa de la acera tiene 6 cm de grosor). El poste queda a la
// derecha, a 2,55 m del centro. Con el giro 0 el frente mira al sur (ver modelos-recuerdos: rumbo = giro + 180).
// La pareja es la misma que la del banco (scripts/lib/couple.mjs), a tamaño real: sentada mide ~1,35 m.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SEAT_BACK, SEAT_FRONT, SEAT_TOP, UNIT_M, drawCouple } from './lib/couple.mjs'
import { Mesh, buildGlb, mat } from './lib/glb.mjs'

const OUT = fileURLToPath(new URL('../public/models/busstop.glb', import.meta.url))

const SCALE_FACTOR = 1 / 5

// --- Medidas (m) ---
const G = 0.06 // grosor de la losa: el suelo de la marquesina queda a esta altura
const H = 2.4 // altura de los montantes
const BX = 1.8 // la marquesina ocupa x ∈ [-BX, BX]
const BZ = 0.7 // y z ∈ [-BZ, BZ]
const POLE_X = 2.55
const POLE_Z = 0.3
const POLE_H = 3.1

/** Un material = una malla. Cada una dibuja en metros y se exporta con SCALE_FACTOR. */
const parts = {}
const part = (name, color, rough = 0.8, emissive) => {
  parts[name] = { mesh: new Mesh(SCALE_FACTOR), material: mat(name, color, rough, emissive) }
  return parts[name].mesh
}

const pavement = part('acera', [0.62, 0.62, 0.6], 0.95)
const frame = part('estructura', [0.17, 0.19, 0.22], 0.5)
const roof = part('techo', [0.85, 0.86, 0.88], 0.6)
const glass = part('cristal', [0.62, 0.82, 0.88], 0.15, [0.05, 0.12, 0.16])
const lightbox = part('cartel-luminoso', [0.98, 0.95, 0.86], 0.4, [0.8, 0.72, 0.5])
const heart = part('corazon', [0.9, 0.2, 0.3], 0.5, [0.35, 0.05, 0.1])
const seat = part('asiento', [0.5, 0.32, 0.18], 0.8)
const plate = part('cartel-azul', [0.05, 0.3, 0.72], 0.5, [0, 0.08, 0.25])
const white = part('cartel-blanco', [0.96, 0.96, 0.94], 0.6)

// --- Losa de acera bajo la marquesina y el poste ---
pavement.box(-BX - 0.35, POLE_X + 0.45, 0, G, -BZ - 0.3, BZ + 0.6)

// --- Marquesina: seis montantes, travesaño superior y techo ligeramente inclinado hacia delante ---
const post = (x, z) => frame.box(x - 0.04, x + 0.04, G, H, z - 0.04, z + 0.04)
for (const [x, z] of [[-BX, -BZ], [-0.6, -BZ], [0.6, -BZ], [BX, -BZ], [-BX, BZ], [BX, BZ]]) post(x, z)
frame.box(-BX - 0.04, BX + 0.04, H - 0.08, H + 0.05, -BZ - 0.04, BZ + 0.04)
// Perfil [y, z] del techo: más alto atrás, desagua hacia delante; sobresale 20 cm por detrás y 30 por delante
roof.extrude(-BX - 0.25, BX + 0.25, [[2.46, -BZ - 0.2], [2.58, -BZ - 0.2], [2.52, BZ + 0.3], [2.4, BZ + 0.3]])

// --- Cristales del fondo (tres paños) y del lateral izquierdo, con zócalo de metal ---
for (const [x0, x1] of [[-BX + 0.04, -0.64], [-0.56, 0.56], [0.64, BX - 0.04]]) glass.box(x0, x1, 0.2, H - 0.08, -BZ + 0.01, -BZ + 0.035)
frame.box(-BX, BX, G, 0.2, -BZ - 0.02, -BZ + 0.04) // zócalo del fondo
glass.box(-BX + 0.015, -BX + 0.035, 0.2, H - 0.08, -BZ + 0.04, BZ - 0.04)
frame.box(-BX - 0.04, -BX + 0.04, G, 0.2, -BZ, BZ) // zócalo del lateral izquierdo

// --- Lateral derecho: cartel luminoso con un corazón de píxeles (mira hacia donde está el poste) ---
frame.box(BX - 0.04, BX + 0.04, G, 0.3, -BZ, BZ) // zócalo
frame.box(BX - 0.05, BX + 0.05, 0.3, 0.35, -BZ + 0.04, BZ - 0.04)
frame.box(BX - 0.05, BX + 0.05, 2.15, 2.2, -BZ + 0.04, BZ - 0.04)
lightbox.box(BX - 0.03, BX + 0.03, 0.35, 2.15, -BZ + 0.1, BZ - 0.1)
{
  const rows = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...']
  const px = 0.1
  const z0 = -(7 * px) / 2
  const y1 = 1.25 + (6 * px) / 2
  rows.forEach((row, r) => {
    for (const run of row.matchAll(/X+/g)) {
      heart.box(BX + 0.03, BX + 0.045, y1 - (r + 1) * px, y1 - r * px, z0 + run.index * px, z0 + (run.index + run[0].length) * px)
    }
  })
}

// --- Banco corrido dentro de la marquesina, pegado al fondo ---
// Tiene la altura (0,47 m sobre el suelo) y el fondo (0,58 m) del asiento sobre el que está dibujada la pareja: ella y él se sientan
// con la espalda junto al borde trasero y las rodillas pasado el delantero. COUPLE_Z es el z del origen de la pareja (un poco por
// delante del cristal del fondo, que acaba en z = -0,665, para que el brazo que la rodea no lo toque) y COUPLE_X su centro, en el del banco.
const COUPLE_X = -0.19
const COUPLE_Z = -0.42
const SEAT_TOP_Y = G + SEAT_TOP * UNIT_M
const SEAT_Z = [COUPLE_Z + SEAT_BACK * UNIT_M, COUPLE_Z + SEAT_FRONT * UNIT_M]
seat.box(-1.2, 0.8, SEAT_TOP_Y - 0.05, SEAT_TOP_Y, SEAT_Z[0], SEAT_Z[1])
for (const x of [-1.1, 0.7]) frame.box(x - 0.03, x + 0.03, G, SEAT_TOP_Y - 0.05, SEAT_Z[0] + 0.05, SEAT_Z[1] - 0.05)
// La pareja se dibuja en unidades de banco: k las pasa a metros y luego a la escala de salida; el desplazamiento ya va en esa escala
const couple = drawCouple({ k: UNIT_M * SCALE_FACTOR, offset: [COUPLE_X * SCALE_FACTOR, G * SCALE_FACTOR, COUPLE_Z * SCALE_FACTOR] })

// --- Poste de la parada: cartel azul con el autobús, y placa blanca con las líneas ---
frame.box(POLE_X - 0.03, POLE_X + 0.03, G, POLE_H, POLE_Z - 0.03, POLE_Z + 0.03)
const HALF_PLATE = 0.015 // medio grosor de las placas (el poste las atraviesa)
plate.box(POLE_X - 0.25, POLE_X + 0.25, 2.45, POLE_H, POLE_Z - HALF_PLATE, POLE_Z + HALF_PLATE)
white.box(POLE_X - 0.2, POLE_X + 0.2, 1.95, 2.35, POLE_Z - HALF_PLATE, POLE_Z + HALF_PLATE)
/** Dibuja un detalle plano en las dos caras de las placas (el cartel se lee desde delante y desde atrás). */
const onBothFaces = (mesh, x0, x1, y0, y1, lift = 0) => {
  const t = 0.006
  const front = POLE_Z + HALF_PLATE + lift
  const back = POLE_Z - HALF_PLATE - lift
  mesh.box(x0, x1, y0, y1, front, front + t)
  mesh.box(x0, x1, y0, y1, back - t, back)
}
// Pictograma del autobús: carrocería blanca, ventanas azules y ruedas
onBothFaces(white, POLE_X - 0.15, POLE_X + 0.15, 2.68, 2.98)
onBothFaces(plate, POLE_X - 0.12, POLE_X + 0.12, 2.8, 2.93, 0.006)
onBothFaces(plate, POLE_X - 0.12, POLE_X + 0.12, 2.7, 2.74, 0.006)
onBothFaces(white, POLE_X - 0.11, POLE_X - 0.03, 2.62, 2.68)
onBothFaces(white, POLE_X + 0.03, POLE_X + 0.11, 2.62, 2.68)
onBothFaces(white, POLE_X - 0.17, POLE_X + 0.17, 2.52, 2.57) // línea de texto
// Placa de líneas: tres renglones
for (const [y, half] of [[2.27, 0.15], [2.17, 0.11], [2.07, 0.13]]) onBothFaces(plate, POLE_X - half, POLE_X + half, y, y + 0.05, 0.006)

const glb = buildGlb(
  'parada-bus',
  [...Object.values(parts).map((p) => p.mesh), ...couple.meshes],
  [...Object.values(parts).map((p) => p.material), ...couple.materials],
  'doce-recuerdos build-busstop-glb',
)
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, glb)
const triangles = [...Object.values(parts).map((p) => p.mesh), ...couple.meshes].reduce((sum, m) => sum + m.indices.length / 3, 0)
console.log(`busstop.glb ${glb.length} bytes, ${triangles} triángulos → ${OUT}`)
