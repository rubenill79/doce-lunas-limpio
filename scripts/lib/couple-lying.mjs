// La pareja TUMBADA en la cama, dormida y abrazada, boca arriba y con las cabezas ladeadas la una hacia la otra. La usa la habitación de hotel
// (scripts/build-hotel-glb.mjs). El aspecto de cada persona (pelo, piel, ropa) es el de siempre (LOOK, en scripts/lib/couple.mjs).
//
// Se dibuja en METROS REALES, con la coronilla hacia el cabecero (-Z) y la cama vista desde el pie (+Z): él a la izquierda y ella a la derecha.
// Cada persona tiene su propio sistema de ejes (ver `frame` en shapes.mjs): x = +X del mundo, y = arriba y z = hacia la coronilla (-Z del mundo),
// con el origen en la base del cuello sobre el colchón. Solo asoma lo que la ropa de cama no tapa: cabeza, hombros y parte del pecho; el resto del
// cuerpo lo dibuja la cama como un bulto bajo el nórdico. Con `tilt` la cabeza se ladea (la oreja hacia el hombro, la cara sigue mirando al techo).
//
// `drawLyingCouple({ k, offset, top, z })`: `top` es la altura del colchón y `z` la z de la base del cuello (el cabecero está en z menor).

import { LOOK } from './couple.mjs'
import { Mesh, mat } from './glb.mjs'
import { beam, frame, lerp, localBox } from './shapes.mjs'

const LIPS = [0.68, 0.28, 0.3]
const rad = (deg) => (deg * Math.PI) / 180

// Medidas de cada persona (m), en sus ejes locales
const SHOULDER = 0.215 // medio ancho de los hombros
const CHEST_TOP = 0.2 // altura del pecho sobre el colchón
const HEAD = { y0: 0.12, y1: 0.32, z0: 0.02, z1: 0.26, half: 0.09 } // la cabeza se hunde en la almohada: y0 queda por debajo de su cara superior

export function drawLyingCouple({ k = 1, offset, top, z }) {
  const make = () => new Mesh(k, offset)
  const eyes = make()
  const beard = make()
  const lips = make()
  const skins = { izquierda: make(), derecha: make() }
  const hairs = { izquierda: make(), derecha: make() }
  const tops = { izquierda: make(), derecha: make() }

  /** Una persona con el centro del cuerpo en x = cx; `dir` es hacia dónde ladea la cabeza (+1 = +X, -1 = -X). */
  function lie(who, { cx, dir, tilt, longHair, hasBeard, sleeves, brow }) {
    const skin = skins[who]
    const hair = hairs[who]
    const top_ = tops[who]
    const body = frame([cx, top, z], [0, 0, -1])
    const head = frame([cx, top, z], [dir * Math.sin(rad(tilt)), 0, -Math.cos(rad(tilt))])
    const { y0, y1, z0, z1, half } = HEAD

    // Tronco: camiseta de manga corta, o top sin mangas con los hombros al aire
    if (sleeves === 'sin') {
      localBox(top_, body, -0.2, 0.2, 0, 0.17, -0.5, -0.15)
      localBox(skin, body, -SHOULDER, SHOULDER, 0, CHEST_TOP, -0.15, -0.04)
      for (const side of [-1, 1]) localBox(top_, body, side * 0.085 - 0.02, side * 0.085 + 0.02, CHEST_TOP - 0.02, CHEST_TOP + 0.004, -0.15, -0.04) // tirantes
    } else {
      localBox(top_, body, -SHOULDER, SHOULDER, 0, CHEST_TOP, -0.5, -0.04)
    }
    localBox(skin, body, -0.04, 0.04, 0.04, 0.16, -0.07, 0.05) // cuello

    // Cabeza boca arriba: la cara mira a +Y; la barbilla está en z0 y la coronilla en z1
    localBox(skin, head, -half, half, y0, y1, z0, z1)
    for (const side of [-1, 1]) {
      const [a, b] = side < 0 ? [-0.063, -0.023] : [0.023, 0.063]
      localBox(eyes, head, a, b, y1 - 0.001, y1 + 0.004, 0.155, 0.166) // ojos cerrados
      localBox(hair, head, side < 0 ? -0.075 : 0.025, side < 0 ? -0.025 : 0.075, y1 - 0.001, y1 + 0.004 + brow, 0.186, 0.198) // cejas
    }
    localBox(skin, head, -0.016, 0.016, y1 - 0.001, y1 + 0.028, 0.095, 0.14) // nariz
    localBox(lips, head, -0.034, 0.034, y1 - 0.001, y1 + 0.006, 0.052, 0.078) // labios
    if (hasBeard) {
      localBox(beard, head, -half - 0.002, half + 0.002, y1 - 0.045, y1 + 0.004, z0, 0.05) // barbilla y mandíbula
      localBox(beard, head, -0.04, 0.04, y1 - 0.001, y1 + 0.006, 0.078, 0.092) // bigote
      for (const side of [-1, 1]) localBox(beard, head, side < 0 ? -half - 0.002 : 0.06, side < 0 ? -0.06 : half + 0.002, y1 - 0.045, y1 + 0.004, 0.05, 0.135) // patillas
    }

    // Pelo: casquete sobre la frente y la coronilla; él, corto y con las orejas a la vista; ella, melena larga a los lados, sobre la almohada y sobre el pecho
    localBox(hair, head, -half - 0.003, half + 0.003, y1 - 0.045, y1 + 0.012, 0.2, z1 + 0.015)
    localBox(hair, head, -half - 0.003, half + 0.003, y0, y1 - 0.03, z1 - 0.015, z1 + 0.015)
    if (longHair) {
      for (const side of [-1, 1]) localBox(hair, head, side < 0 ? -half - 0.025 : half - 0.005, side < 0 ? -half + 0.005 : half + 0.025, y0 + 0.01, y1 + 0.008, 0.01, z1)
      localBox(hair, head, -0.23, 0.23, 0.14, 0.17, 0.12, 0.42) // extendida sobre la almohada
      for (const side of [-1, 1]) localBox(hair, body, side < 0 ? -0.13 : 0.07, side < 0 ? -0.07 : 0.13, CHEST_TOP - 0.01, CHEST_TOP + 0.025, -0.24, -0.02) // sobre el pecho
    } else {
      for (const side of [-1, 1]) {
        localBox(hair, head, side < 0 ? -half - 0.003 : half - 0.01, side < 0 ? -half + 0.01 : half + 0.003, y1 - 0.12, y1 + 0.004, 0.13, z1) // patillas
        localBox(skin, head, side < 0 ? -half - 0.012 : half, side < 0 ? -half : half + 0.012, y0 + 0.07, y1 - 0.06, 0.09, 0.15) // orejas
      }
    }
  }

  // Él (izquierda), con la cabeza ladeada hacia ella; ella (derecha), más ladeada, apoyada casi sobre su hombro
  lie('izquierda', { cx: -0.24, dir: 1, tilt: 20, longHair: false, hasBeard: true, sleeves: 'cortas', brow: 0.004 })
  lie('derecha', { cx: 0.24, dir: -1, tilt: 32, longHair: true, hasBeard: false, sleeves: 'sin', brow: 0.002 })

  // Manos sobre el pecho de él: ella le rodea con el brazo por encima y él pone su mano sobre la suya; con la otra mano le sujeta el hombro a ella
  const point = (x, y, dz) => [x, top + y, z + dz]
  const her = [point(0.07, 0.17, 0.09), point(-0.1, 0.255, 0.13), point(-0.3, 0.25, 0.17)]
  beam(skins.derecha, her[0], her[1], 0.07)
  beam(skins.derecha, her[1], her[2], 0.065)
  beam(skins.derecha, lerp(her[1], her[2], 0.7), lerp(her[2], [her[2][0] - 0.05, her[2][1], her[2][2] + 0.01], 1), 0.085) // mano
  beam(skins.izquierda, point(-0.36, 0.3, 0.14), point(-0.24, 0.3, 0.17), 0.075) // la mano de él, encima
  beam(skins.izquierda, point(0.36, 0.215, 0.1), point(0.47, 0.215, 0.1), 0.07) // la otra mano de él, en el hombro de ella

  return {
    meshes: [skins.izquierda, skins.derecha, eyes, hairs.izquierda, hairs.derecha, tops.izquierda, tops.derecha, beard, lips],
    materials: [
      mat('piel-izquierda', LOOK.izquierda.piel, 0.75),
      mat('piel-derecha', LOOK.derecha.piel, 0.75),
      mat('ojos', LOOK.ojos, 0.6),
      mat('pelo-izquierda', LOOK.izquierda.pelo, 0.9),
      mat('pelo-derecha', LOOK.derecha.pelo, 0.9),
      mat('ropa-izquierda', LOOK.izquierda.ropa, 0.85),
      mat('ropa-derecha', LOOK.derecha.ropa, 0.85),
      mat('barba', LOOK.izquierda.barba, 0.95),
      mat('labios', LIPS, 0.6),
    ],
  }
}
