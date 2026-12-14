// Genera public/models/photographer.glb: la escena del recuerdo 8 (el Retiro): la pareja de pie, besándose y abrazados, y delante, en un trípode,
// la cámara del fotógrafo que les hizo la foto sin que se dieran cuenta (ver el texto del recuerdo en src/data/months.ts). Nada más: ni banco ni suelo.
// Sin dependencias: escribe el glTF binario a mano (ver scripts/lib/glb.mjs).
//
// Uso:  node scripts/build-photographer-glb.mjs
//
// Se dibuja en METROS REALES y se exporta a 3/5 (SCALE_FACTOR): los recuerdos se colocan a escala 5, que es el mínimo del editor, y así a escala 5
// sale 3 veces mayor que lo real (como los bancos, que también salen unos 3 veces más grandes): él mide ~5,4 m. La pareja es scripts/lib/couple-standing.mjs.
//
// Ejes del modelo: Y arriba, +X a la derecha viendo la escena de frente; él a la izquierda mirando a +X y ella a la derecha mirando a -X, de perfil
// para quien mira desde +Z. La cámara del fotógrafo queda delante (+Z) y un poco a la izquierda. Origen: el centro de la pareja, a ras del suelo.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { drawStandingKiss } from './lib/couple-standing.mjs'
import { Mesh, buildGlb, mat } from './lib/glb.mjs'
import { beam, frame, localBox, norm, prism, sub } from './lib/shapes.mjs'

const OUT = fileURLToPath(new URL('../public/models/photographer.glb', import.meta.url))
const SCALE_FACTOR = 3 / 5

/** Un material = una malla. Cada una dibuja en metros y se exporta con SCALE_FACTOR. */
const parts = {}
const part = (name, color, rough = 0.8, emissive) => {
  parts[name] = { mesh: new Mesh(SCALE_FACTOR), material: mat(name, color, rough, emissive) }
  return parts[name].mesh
}

const black = part('negro', [0.07, 0.07, 0.08], 0.5)
const chrome = part('cromo', [0.75, 0.75, 0.78], 0.25)
const whiteLens = part('objetivo-blanco', [0.93, 0.93, 0.9], 0.4)
const lensGlass = part('cristal', [0.1, 0.18, 0.3], 0.1)
const flash = part('flash', [1, 0.98, 0.85], 0.4, [0.9, 0.88, 0.7])

// --- La pareja de pie, besándose ---
const couple = drawStandingKiss({ k: SCALE_FACTOR })

// --- El fotógrafo: una cámara réflex con un teleobjetivo blanco sobre un trípode, delante a la izquierda y apuntando a las caras de la pareja ---
// El trípode y la cámara van un 30 % más grandes que los reales (KS): a tamaño real se perdían al lado de la pareja.
const KS = 1.3
const TX = -0.95
const TZ = 1.7
const HEAD_Y = 1.12 * KS // donde se juntan las patas
const LEG_R = 0.62 * KS // cuánto se abren las patas
const target = [0, 1.62, 0] // las caras de la pareja
const aim = norm([target[0] - TX, 0, target[2] - TZ])
for (let i = 0; i < 3; i++) {
  const a = Math.atan2(aim[2], aim[0]) + (i * 2 * Math.PI) / 3
  const fx = TX + LEG_R * Math.cos(a)
  const fz = TZ + LEG_R * Math.sin(a)
  beam(black, [TX, HEAD_Y, TZ], [fx, 0, fz], 0.03 * KS)
  black.box(fx - 0.025 * KS, fx + 0.025 * KS, 0, 0.03 * KS, fz - 0.025 * KS, fz + 0.025 * KS) // contera
}
black.box(TX - 0.016 * KS, TX + 0.016 * KS, HEAD_Y, 1.4 * KS, TZ - 0.016 * KS, TZ + 0.016 * KS) // columna central
black.box(TX - 0.05 * KS, TX + 0.05 * KS, 1.4 * KS, 1.445 * KS, TZ - 0.04 * KS, TZ + 0.04 * KS) // rótula
chrome.box(TX - 0.052 * KS, TX + 0.052 * KS, 1.4 * KS, 1.41 * KS, TZ - 0.042 * KS, TZ + 0.042 * KS) // anillo de la rótula
const camOrigin = [TX, 1.52 * KS, TZ]
const T = frame(camOrigin, sub(target, camOrigin), KS)
localBox(black, T, -0.04, 0.04, -0.075, -0.055, -0.035, 0.03) // placa de anclaje
localBox(black, T, -0.09, 0.09, -0.055, 0.06, -0.05, 0.045) // cuerpo
localBox(black, T, -0.022, 0.022, 0.06, 0.085, -0.035, 0.02) // visor
localBox(flash, T, -0.02, 0.02, 0.085, 0.103, -0.025, 0.0) // flash
localBox(black, T, -0.02, 0.02, 0.06, 0.085, 0.02, 0.04) // comienzo del capuchón del flash
localBox(black, T, 0.065, 0.092, -0.06, 0.04, -0.06, 0.05) // empuñadura
prism(whiteLens, T, 0.055, 0.045, 0.3) // teleobjetivo blanco
prism(chrome, T, 0.058, 0.13, 0.14) // anillo de enfoque
prism(black, T, 0.06, 0.3, 0.335) // parasol
prism(lensGlass, T, 0.05, 0.335, 0.338) // cristal

const meshes = [...Object.values(parts).map((p) => p.mesh), ...couple.meshes]
const materials = [...Object.values(parts).map((p) => p.material), ...couple.materials]
const glb = buildGlb('fotografo', meshes, materials, 'doce-recuerdos build-photographer-glb')
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, glb)
const triangles = meshes.reduce((sum, m) => sum + m.indices.length / 3, 0)
console.log(`photographer.glb ${glb.length} bytes, ${triangles} triángulos → ${OUT}`)
