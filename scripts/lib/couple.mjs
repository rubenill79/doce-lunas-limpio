// La pareja sentada, low poly: ella con la cabeza apoyada en el hombro de la otra persona, que la rodea con el brazo.
// La usan el banco (scripts/build-bench-glb.mjs) y la parada de autobús (scripts/build-busstop-glb.mjs).
//
// Se dibuja en "unidades de banco": 1 unidad ≈ 1,6 m (`UNIT_M`), de modo que sentadas miden ~0,84 unidades. El origen es
// el centro de la pareja a ras del suelo, y se sientan sobre un asiento cuya cara superior está a `SEAT_TOP` de altura,
// que termina en z = `SEAT_FRONT` (las piernas tienen que colgar por delante) y mira a +Z.
// `drawCouple({ k, offset })` las dibuja ya escaladas (`k` multiplica todas las medidas) y desplazadas (`offset`, en las
// unidades de salida): la parada las pone a tamaño real y sobre su banco.
//
// El aspecto de cada persona (pelo, piel, ropa) está en LOOK, justo antes de dibujarlas.
// Con `glasses3d` los dos llevan unas gafas de 3D (montura negra rectangular, con las patillas hacia las orejas): las usa el cine.

import { Mesh, mat } from './glb.mjs'

/** Metros reales que mide una unidad de banco */
export const UNIT_M = 1.6
/** Altura de la cara superior del asiento sobre la que se sientan */
export const SEAT_TOP = 0.295
/** z del borde delantero del asiento: las piernas tienen que quedar pasado él */
export const SEAT_FRONT = 0.24
/** z del borde trasero del asiento (la espalda se apoya cerca de él) */
export const SEAT_BACK = -0.12

// Cada persona se dibuja con cajas: piernas y zapatillas fijas, y tronco, brazos y cabeza que giran (inclinación).
// `lean` inclina el tronco desde la cadera y `tilt` la cabeza desde el cuello, en grados hacia -X (hacia la persona de la izquierda).
// El aspecto sale de una foto de los dos; en ella no se ven el pantalón ni las zapatillas, así que esos colores son inventados.
export const LOOK = {
  ojos: [0.1, 0.07, 0.07],
  pantalon: [0.17, 0.2, 0.3], // inventado
  zapatillas: [0.93, 0.92, 0.88], // inventado
  oro: [0.93, 0.74, 0.28],
  // A la izquierda viendo el banco de frente: pelo corto castaño oscuro, cejas marcadas, barba corta y camiseta blanca de punto
  izquierda: { piel: [0.88, 0.68, 0.54], pelo: [0.17, 0.11, 0.08], barba: [0.32, 0.23, 0.18], ropa: [0.93, 0.92, 0.89] },
  // A la derecha, la que apoya la cabeza: melena larga y lisa casi negra con raya en medio, piel morena,
  // top de crochet blanco roto con los hombros y los brazos al aire, colgante y pendiente dorados
  derecha: { piel: [0.76, 0.53, 0.38], pelo: [0.12, 0.09, 0.09], ropa: [0.9, 0.86, 0.8] },
}

const SEAT = SEAT_TOP // cara superior del asiento
const KNEE = SEAT + 0.075 // parte alta de los muslos
const KNEE_Z = SEAT_FRONT + 0.075 // z de la rodilla

const HIM = { cx: -0.14, torso: 0.33, head: 0.15, lean: 0, tilt: 0, longHair: false, eyesClosed: false, armsAround: true, sleeves: 'cortas', hasBeard: true, brow: 0.012, jewelry: false }
const HER = { cx: 0.11, torso: 0.31, head: 0.14, lean: 5, tilt: 24, longHair: true, eyesClosed: true, armsAround: false, sleeves: 'sin', hasBeard: false, brow: 0.007, jewelry: true }

/**
 * Dibuja la pareja y devuelve { meshes, materials } (en el mismo orden, una malla por material).
 * Las mallas van en orden fijo: piel de cada uno, ojos, pantalón, zapatillas, pelo de cada uno, ropa de cada uno, barba y oro.
 */
export function drawCouple({ k = 1, offset, glasses3d = false } = {}) {
  const make = () => new Mesh(k, offset)
  const eyes = make()
  const pants = make()
  const shoes = make()
  const gold = make()
  const beard = make()
  const specs = make()
  const skins = { izquierda: make(), derecha: make() }
  const hairs = { izquierda: make(), derecha: make() }
  const tops = { izquierda: make(), derecha: make() }

  /**
   * Dibuja una persona sentada con el centro del cuerpo en x = cx.
   * `sleeves`: 'cortas' (manga corta, antebrazos al aire) o 'sin' (hombros y brazos al aire, como un top de tirantes).
   */
  function sit(who, { cx, torso, head, lean, tilt, longHair, eyesClosed, armsAround, sleeves, hasBeard, brow, jewelry, glasses }) {
    const hair = hairs[who]
    const top = tops[who]
    const skin = skins[who]
    const hip = [[cx, SEAT + 0.005], lean]
    const shoulderY = SEAT + 0.005 + torso
    const neck = [[cx, shoulderY], tilt] // la cabeza gira sobre su base del cuello y luego se inclina con el tronco
    const upper = [hip]
    const crown = [neck, hip]
    const chinY = shoulderY + 0.03
    const headTop = chinY + head
    const half = head / 2

    // Piernas: muslos sobre el asiento hasta pasar su borde delantero (z = 0,24), pantorrillas colgando por delante de él y zapatillas
    for (const [x0, x1] of [[cx - 0.095, cx - 0.005], [cx + 0.005, cx + 0.095]]) {
      pants.box(x0, x1, SEAT, KNEE, -0.03, KNEE_Z)
      pants.box(x0, x1, 0.04, KNEE, SEAT_FRONT + 0.015, KNEE_Z)
      shoes.box(x0 - 0.005, x1 + 0.005, 0, 0.04, SEAT_FRONT, KNEE_Z + 0.105)
    }

    // Tronco con la ropa. El top de tirantes deja los hombros al aire: arriba se estrecha y los lados son piel
    if (sleeves === 'sin') {
      top.tiltedBox(cx - 0.1, cx + 0.1, SEAT + 0.005, shoulderY - 0.08, -0.1, 0.04, upper)
      top.tiltedBox(cx - 0.06, cx + 0.06, shoulderY - 0.08, shoulderY, -0.1, 0.04, upper)
      for (const side of [-1, 1]) skin.tiltedBox(side < 0 ? cx - 0.1 : cx + 0.06, side < 0 ? cx - 0.06 : cx + 0.1, shoulderY - 0.08, shoulderY, -0.1, 0.04, upper)
    } else {
      top.tiltedBox(cx - 0.1, cx + 0.1, SEAT + 0.005, shoulderY, -0.1, 0.04, upper)
    }
    // Brazos: el de fuera cuelga y la mano descansa en el regazo
    const armTop = shoulderY - 0.02
    const sleeveEnd = sleeves === 'cortas' ? armTop - 0.09 : armTop
    for (const side of [-1, 1]) {
      if (armsAround && side === 1) continue // este brazo rodea a la otra persona por detrás
      const [outer0, outer1] = side < 0 ? [cx - 0.145, cx - 0.1] : [cx + 0.1, cx + 0.145]
      // El antebrazo arranca en el codo (abajo del brazo, a su misma profundidad) y sale hacia delante por el costado del tronco,
      // un poco metido en él: así la mano que asoma por delante se ve unida al brazo. Si el antebrazo empezara dentro del
      // tronco, quedaría tapado y la mano parecería flotar sola delante de la barriga.
      const [fore0, fore1] = side < 0 ? [cx - 0.13, cx - 0.07] : [cx + 0.07, cx + 0.13]
      skin.tiltedBox(outer0, outer1, KNEE, sleeveEnd, -0.075, -0.005, upper) // brazo, hasta el codo
      if (sleeveEnd < armTop) top.tiltedBox(outer0 - 0.004, outer1 + 0.004, sleeveEnd, armTop, -0.079, -0.001, upper) // manga corta
      skin.tiltedBox(fore0, fore1, KNEE, KNEE + 0.05, -0.075, 0.075, upper) // antebrazo
      skin.tiltedBox(fore0 + 0.005, fore1 - 0.005, KNEE, KNEE + 0.04, 0.075, 0.13, upper) // mano, apoyada en el muslo
    }

    // Cuello y cabeza (ojos abiertos, o cerrados como dos rayas) con las cejas, del color del pelo
    skin.tiltedBox(cx - 0.03, cx + 0.03, shoulderY - 0.01, shoulderY + 0.035, -0.055, 0.005, crown)
    skin.tiltedBox(cx - half, cx + half, chinY, headTop, -0.08, 0.06, crown)
    const eyeY = headTop - head * 0.42
    const eyeH = eyesClosed ? 0.006 : 0.018
    const browY = eyeY + eyeH + 0.004
    for (const side of [-1, 1]) {
      eyes.tiltedBox(cx + side * 0.032 - 0.01, cx + side * 0.032 + 0.01, eyeY, eyeY + eyeH, 0.06, 0.066, crown)
      hair.tiltedBox(cx + side * 0.032 - 0.017, cx + side * 0.032 + 0.017, browY, browY + brow, 0.06, 0.068, crown)
    }

    // Gafas de 3D: un marco rectangular alrededor de cada ojo (delante de las cejas), puente y una patilla a cada lado de la cabeza
    if (glasses) {
      const top = eyeY + eyeH + 0.014
      const bottom = eyeY - 0.016
      const t = 0.007
      for (const side of [-1, 1]) {
        const ex = cx + side * 0.032
        specs.tiltedBox(ex - 0.026, ex + 0.026, top - t, top, 0.07, 0.078, crown)
        specs.tiltedBox(ex - 0.026, ex + 0.026, bottom, bottom + t, 0.07, 0.078, crown)
        specs.tiltedBox(ex - 0.026, ex - 0.026 + t, bottom, top, 0.07, 0.078, crown)
        specs.tiltedBox(ex + 0.026 - t, ex + 0.026, bottom, top, 0.07, 0.078, crown)
        const [t0, t1] = side < 0 ? [cx - half - 0.013, cx - half - 0.004] : [cx + half + 0.004, cx + half + 0.013]
        specs.tiltedBox(t0, t1, eyeY, eyeY + 0.01, 0, 0.078, crown) // patilla
      }
      specs.tiltedBox(cx - 0.008, cx + 0.008, eyeY + 0.005, eyeY + 0.014, 0.07, 0.078, crown) // puente
    }

    // Barba corta: mandíbula y barbilla, y las patillas que suben por las mejillas
    if (hasBeard) {
      beard.tiltedBox(cx - half - 0.003, cx + half + 0.003, chinY - 0.002, chinY + head * 0.3, -0.02, 0.066, crown)
      for (const side of [-1, 1]) {
        const [x0, x1] = side < 0 ? [cx - half - 0.003, cx - half + 0.026] : [cx + half - 0.026, cx + half + 0.003]
        beard.tiltedBox(x0, x1, chinY, eyeY - 0.012, -0.02, 0.064, crown)
      }
    }

    // Pelo. Corto: casquete que sube en copete y cubre la frente hasta cerca de las cejas. Largo: raya en medio (dos cortinas
    // con la frente al aire), nuca y melena por los lados, y dos mechones por delante, sobre el pecho
    const cap = longHair ? 0.03 : 0.02
    hair.tiltedBox(cx - half - 0.007, cx + half + 0.007, headTop - cap, headTop + 0.025, -0.087, longHair ? 0.05 : 0.07, crown)
    hair.tiltedBox(cx - half - 0.007, cx + half + 0.007, shoulderY + (longHair ? -0.06 : 0.06), headTop, -0.1, -0.07, crown)
    if (longHair) {
      hair.tiltedBox(cx - half, cx - 0.018, headTop - 0.04, headTop, 0.058, 0.07, crown)
      hair.tiltedBox(cx + 0.018, cx + half, headTop - 0.04, headTop, 0.058, 0.07, crown)
      for (const side of [-1, 1]) hair.tiltedBox(cx + side * 0.06 - 0.015, cx + side * 0.06 + 0.015, shoulderY - 0.13, shoulderY + 0.005, 0.04, 0.052, upper)
    }
    for (const side of [-1, 1]) {
      const [x0, x1] = side < 0 ? [cx - half - 0.012, cx - half] : [cx + half, cx + half + 0.012]
      hair.tiltedBox(x0, x1, longHair ? shoulderY - 0.03 : headTop - 0.07, headTop, -0.09, longHair ? 0.03 : 0.0, crown)
    }

    // Oro: colgante (cadena y chapa) sobre el pecho y un pendiente de aro junto a la mejilla de fuera, por delante del pelo
    if (jewelry) {
      gold.tiltedBox(cx - 0.005, cx + 0.005, shoulderY - 0.07, shoulderY - 0.01, 0.04, 0.046, upper)
      gold.tiltedBox(cx - 0.012, cx + 0.012, shoulderY - 0.1, shoulderY - 0.065, 0.04, 0.048, upper)
      gold.tiltedBox(cx + half - 0.004, cx + half + 0.012, eyeY - 0.045, eyeY - 0.012, 0.03, 0.042, crown)
    }
  }

  sit('izquierda', { ...HIM, glasses: glasses3d })
  sit('derecha', { ...HER, glasses: glasses3d })
  // El brazo de la persona de la izquierda pasa por detrás de ella (entre su espalda y el respaldo): manga, antebrazo, y la mano le cae sobre el hombro de fuera
  const hugY = SEAT + 0.005 + HIM.torso - 0.1
  const hugSleeveEnd = HIM.cx + 0.12
  tops.izquierda.box(HIM.cx + 0.03, hugSleeveEnd, hugY, hugY + 0.055, -0.148, -0.105)
  skins.izquierda.box(hugSleeveEnd, HER.cx + 0.1, hugY + 0.004, hugY + 0.051, -0.146, -0.107)
  skins.izquierda.box(HER.cx + 0.1, HER.cx + 0.165, hugY, hugY + 0.055, -0.14, -0.045)

  return {
    meshes: [skins.izquierda, skins.derecha, eyes, pants, shoes, hairs.izquierda, hairs.derecha, tops.izquierda, tops.derecha, beard, gold, ...(glasses3d ? [specs] : [])],
    materials: [
      mat('piel-izquierda', LOOK.izquierda.piel, 0.75),
      mat('piel-derecha', LOOK.derecha.piel, 0.75),
      mat('ojos', LOOK.ojos, 0.6),
      mat('pantalon', LOOK.pantalon, 0.85),
      mat('zapatillas', LOOK.zapatillas, 0.7),
      mat('pelo-izquierda', LOOK.izquierda.pelo, 0.9),
      mat('pelo-derecha', LOOK.derecha.pelo, 0.9),
      mat('ropa-izquierda', LOOK.izquierda.ropa, 0.85),
      mat('ropa-derecha', LOOK.derecha.ropa, 0.85),
      mat('barba', LOOK.izquierda.barba, 0.95),
      mat('oro', LOOK.oro, 0.35),
      ...(glasses3d ? [mat('gafas-3d', [0.05, 0.05, 0.06], 0.35)] : []),
    ],
  }
}
