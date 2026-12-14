// Genera public/models/bench.glb: un banco de parque (listones de madera sobre bastidor de hierro verde) con una
// pareja sentada, low poly: ella con la cabeza apoyada en el hombro de la otra persona, que la rodea con el brazo.
// Sin dependencias: escribe el glTF binario a mano, igual que las otras maquetas del proyecto.
//
// Uso:  node scripts/build-bench-glb.mjs
//
// Unidades de modelo: ~1,1 de largo × 0,85 de alto (con las cabezas) × 0,46 de fondo, Y arriba, el asiento mira a +Z.
// Mide así a propósito: los recuerdos se colocan a escala ~5 (mínimo del editor), con lo que sale un
// banco de unos 6 m, de presencia parecida a la del placeholder que sustituye (1 × 1,35).
// Las figuras están a la escala de un banco real (1 unidad ≈ 1,6 m): sentadas miden ~0,84 unidades.
// El aspecto de cada persona (pelo, piel, ropa) está en scripts/lib/couple.mjs.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { drawCouple, SEAT_TOP } from './lib/couple.mjs'
import { Mesh, buildGlb, mat } from './lib/glb.mjs'

const OUT = fileURLToPath(new URL('../public/models/bench.glb', import.meta.url))

// --- Medidas ---
const HALF = 0.56 // medio largo del asiento
const FRAME = [0.5, 0.56] // grosor en X del bastidor de cada extremo (±)
const SEAT_Y = [0.27, SEAT_TOP] // la pareja se sienta sobre esta altura; el último listón acaba en z = 0,24 (SEAT_FRONT)
const ARM_Y = [0.43, 0.46]
/** Z del frente del respaldo a la altura y: se inclina hacia atrás al subir. */
const rake = (y) => -0.12 - 0.22 * (y - 0.3)

const wood = new Mesh()
// Asiento: tres listones de 0,10 de fondo con 0,03 de hueco
for (const [z0, z1] of [[-0.12, -0.02], [0.01, 0.11], [0.14, 0.24]]) wood.box(-HALF, HALF, SEAT_Y[0], SEAT_Y[1], z0, z1)
// Respaldo: tres listones inclinados, atornillados por delante de los montantes
for (const [y0, y1] of [[0.34, 0.405], [0.435, 0.5], [0.53, 0.595]]) {
  wood.extrude(-HALF, HALF, [[y0, rake(y0)], [y1, rake(y1)], [y1, rake(y1) + 0.02], [y0, rake(y0) + 0.02]])
}

const iron = new Mesh()
for (const side of [-1, 1]) {
  const [x0, x1] = side < 0 ? [-FRAME[1], -FRAME[0]] : FRAME
  iron.box(x0, x1, 0, 0.45, 0.17, 0.21) // pata delantera, sube hasta el reposabrazos
  iron.box(x0, x1, 0, SEAT_Y[0], -0.16, -0.12) // pata trasera
  iron.box(x0, x1, 0.24, SEAT_Y[0], -0.16, 0.21) // larguero bajo el asiento
  iron.extrude(x0, x1, [[SEAT_Y[0], rake(SEAT_Y[0]) - 0.04], [0.6, rake(0.6) - 0.04], [0.6, rake(0.6)], [SEAT_Y[0], rake(SEAT_Y[0])]]) // montante del respaldo
  iron.box(x0, x1, ARM_Y[0], ARM_Y[1], -0.19, 0.21) // reposabrazos
}

// --- La pareja ---
// Sentada sobre el asiento (SEAT_TOP, SEAT_FRONT): la dibuja scripts/lib/couple.mjs, la misma que va en la parada de autobús.
const couple = drawCouple()

const meshes = [wood, iron, ...couple.meshes]
const materials = [mat('madera', [0.62, 0.4, 0.22], 0.8), mat('hierro', [0.1, 0.28, 0.2], 0.55), ...couple.materials]

const glb = buildGlb('banco-pareja', meshes, materials, 'doce-recuerdos build-bench-glb')
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, glb)
const triangles = meshes.reduce((sum, m) => sum + m.indices.length / 3, 0)
console.log(`bench.glb ${glb.length} bytes, ${triangles} triángulos → ${OUT}`)
