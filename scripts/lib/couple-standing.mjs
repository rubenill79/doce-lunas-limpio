// La pareja DE PIE, besándose y abrazados, de perfil: él a la izquierda mirando a +X y ella a la derecha mirando a -X (vistos de frente, desde +Z).
// La usa la escena del fotógrafo del Retiro (scripts/build-photographer-glb.mjs). El aspecto de cada persona (pelo, piel, ropa) es el de siempre
// (LOOK, en scripts/lib/couple.mjs); aquí solo cambia la pose.
//
// Se dibuja en METROS REALES: los dos miden 1,80 m (el usuario dijo que ella es igual de alta que él, así que se besan a la misma altura y sin
// ponerse de puntillas). El origen es el centro de la pareja a ras del suelo. `drawStandingKiss({ k, offset })` los dibuja ya escalados (`k`) y desplazados (`offset`), como `drawCouple`.
//
// Cada persona se dibuja "de perfil" directamente, con su frente hacia +X o -X (`dir`): en coordenadas locales f (hacia delante), w (a lo ancho,
// que es el eje Z del mundo) e y. Así una inclinación en el plano XY es un gesto de perfil: inclinar el tronco hacia el otro o cabecear. Los
// brazos son vigas entre hombro, codo y mano; sus puntos siguen la inclinación del tronco.

import { LOOK } from './couple.mjs'
import { Mesh, mat } from './glb.mjs'
import { beam, lerp } from './shapes.mjs'

const LIPS = [0.68, 0.28, 0.3]

// Un paso de giro en el plano XY, igual que Mesh.tiltedBox: [[px, py], grados]; positivo lleva la parte de arriba hacia -X
const turnPoint = ([x, y, z], [[px, py], deg]) => {
  const a = (deg * Math.PI) / 180
  const dx = x - px
  const dy = y - py
  return [px + dx * Math.cos(a) - dy * Math.sin(a), py + dx * Math.sin(a) + dy * Math.cos(a), z]
}

export function drawStandingKiss({ k = 1, offset } = {}) {
  const make = () => new Mesh(k, offset)
  const eyes = make()
  const pants = make()
  const shoes = make()
  const gold = make()
  const beard = make()
  const lips = make()
  const skins = { izquierda: make(), derecha: make() }
  const hairs = { izquierda: make(), derecha: make() }
  const tops = { izquierda: make(), derecha: make() }

  /**
   * Una persona de pie con el centro del cuerpo en x = cx y la cara hacia `dir` (+1 = +X, -1 = -X). `s` escala sus medidas, `lift` la levanta
   * (puntillas), `lean` inclina el tronco hacia el otro y `nod` la cabeza (positivo = hacia delante y abajo). `arms` da el codo y la mano
   * [f, w, y respecto al hombro] de un brazo; el otro es su simétrico en w.
   */
  function stand(who, { dir, cx, s, lift, lean, nod, longHair, hasBeard, sleeves, jewelry, brow, arms }) {
    const skin = skins[who]
    const hair = hairs[who]
    const top = tops[who]
    const X = (f) => cx + dir * f
    /** Caja en coordenadas locales (f hacia delante, w a lo ancho, y arriba) con giros opcionales */
    const B = (mesh, f0, f1, w0, w1, y0, y1, turns = []) => {
      const a = X(f0)
      const b = X(f1)
      mesh.tiltedBox(Math.min(a, b), Math.max(a, b), y0, y1, w0, w1, turns)
    }

    const hipY = 0.93 * s + lift
    const shoulderY = hipY + 0.57 * s
    const chinY = shoulderY + 0.07 * s
    const headH = 0.24 * s
    const headTop = chinY + headH
    const upper = [[[cx, hipY], -dir * lean]]
    const crown = [[[cx, shoulderY], -dir * nod], ...upper] // la cabeza gira sobre el cuello y luego con todo el tronco
    const place = ([f, w, y], turns) => turns.reduce(turnPoint, [X(f), y, w])

    // Piernas rectas y zapatillas; con `lift` la zapatilla se inclina sobre la punta y el talón se levanta
    const toe = 0.26 * s
    const heelLift = Math.asin(Math.min(0.99, lift / (0.33 * s)))
    for (const side of [-1, 1]) {
      const [w0, w1] = side < 0 ? [-0.115 * s, -0.015 * s] : [0.015 * s, 0.115 * s]
      B(pants, -0.075 * s, 0.075 * s, w0, w1, lift + 0.06 * s, hipY + 0.03 * s)
      B(shoes, -0.07 * s, toe, w0 - 0.005, w1 + 0.005, 0, 0.08 * s, lift ? [[[X(toe), 0], -dir * (heelLift * 180) / Math.PI]] : [])
    }

    // Tronco: él con camiseta de manga corta; ella con un top sin mangas (hombros al aire) y pantalón en la cintura
    B(pants, -0.115 * s, 0.115 * s, -0.205 * s, 0.205 * s, hipY - 0.02 * s, hipY + 0.1 * s, upper)
    if (sleeves === 'sin') {
      B(top, -0.1 * s, 0.1 * s, -0.16 * s, 0.16 * s, hipY + 0.1 * s, shoulderY - 0.09 * s, upper)
      B(top, -0.1 * s, 0.1 * s, -0.1 * s, 0.1 * s, shoulderY - 0.09 * s, shoulderY, upper)
      for (const side of [-1, 1]) B(skin, -0.1 * s, 0.1 * s, side < 0 ? -0.16 * s : 0.1 * s, side < 0 ? -0.1 * s : 0.16 * s, shoulderY - 0.09 * s, shoulderY, upper)
    } else {
      B(top, -0.11 * s, 0.11 * s, -0.2 * s, 0.2 * s, hipY + 0.1 * s, shoulderY, upper)
    }

    // Brazos: hombro → codo → mano. Con manga corta, la manga cubre la parte de arriba del brazo
    for (const q of [-1, 1]) {
      const shoulder = place([0, q * (sleeves === 'sin' ? 0.185 : 0.235) * s, shoulderY - 0.05 * s], upper)
      const elbow = place([arms.elbow[0] * s, q * arms.elbow[1] * s, shoulderY + arms.elbow[2] * s], upper)
      const hand = place([arms.hand[0] * s, q * arms.hand[1] * s, shoulderY + arms.hand[2] * s], upper)
      beam(skin, shoulder, elbow, 0.085 * s)
      if (sleeves !== 'sin') beam(top, shoulder, lerp(shoulder, elbow, 0.6), 0.115 * s)
      beam(skin, elbow, hand, 0.075 * s)
      beam(skin, lerp(elbow, hand, 0.8), hand, 0.1 * s) // la mano
    }

    // Cuello y cabeza de perfil: ojos cerrados y ceja en las dos mejillas, nariz y labios por delante
    B(skin, -0.04 * s, 0.05 * s, -0.045 * s, 0.045 * s, shoulderY - 0.01, chinY + 0.02 * s, crown)
    B(skin, -0.095 * s, 0.1 * s, -0.09 * s, 0.09 * s, chinY, headTop, crown)
    const eyeY = headTop - 0.42 * headH
    for (const side of [-1, 1]) {
      const [w0, w1] = side < 0 ? [-0.096 * s, -0.09 * s] : [0.09 * s, 0.096 * s]
      B(eyes, 0.025 * s, 0.075 * s, w0, w1, eyeY, eyeY + 0.008 * s, crown)
      B(hair, 0.01 * s, 0.088 * s, side < 0 ? w0 - 0.002 : w0, side < 0 ? w1 : w1 + 0.002, eyeY + 0.02 * s, eyeY + 0.02 * s + brow * s, crown)
    }
    B(skin, 0.1 * s, 0.13 * s, -0.02 * s, 0.02 * s, eyeY - 0.075 * s, eyeY - 0.012 * s, crown) // nariz
    B(lips, 0.1 * s, 0.109 * s, -0.036 * s, 0.036 * s, chinY + 0.055 * s, chinY + 0.078 * s, crown) // labios

    // Barba corta (mandíbula, barbilla y patillas) o, en ella, la melena larga que cae por detrás hasta media espalda
    if (hasBeard) {
      B(beard, -0.095 * s, 0.103 * s, -0.094 * s, 0.094 * s, chinY - 0.002, chinY + 0.052 * s, crown)
      for (const side of [-1, 1]) B(beard, -0.095 * s, 0.0, side < 0 ? -0.094 * s : 0.085 * s, side < 0 ? -0.085 * s : 0.094 * s, chinY, eyeY - 0.012 * s, crown)
    }
    B(hair, -0.1 * s, 0.1 * s, -0.096 * s, 0.096 * s, headTop - 0.035 * s, headTop + 0.025 * s, crown) // casquete
    if (longHair) {
      B(hair, -0.135 * s, -0.08 * s, -0.1 * s, 0.1 * s, shoulderY - 0.3 * s, headTop, crown) // melena por detrás
      for (const side of [-1, 1]) B(hair, -0.11 * s, 0.0, side < 0 ? -0.104 * s : 0.09 * s, side < 0 ? -0.09 * s : 0.104 * s, shoulderY - 0.14 * s, headTop - 0.03 * s, crown)
    } else {
      B(hair, -0.104 * s, -0.07 * s, -0.096 * s, 0.096 * s, headTop - 0.1 * s, headTop, crown) // nuca
      for (const side of [-1, 1]) B(hair, -0.1 * s, 0.0, side < 0 ? -0.1 * s : 0.09 * s, side < 0 ? -0.09 * s : 0.1 * s, headTop - 0.1 * s, headTop, crown)
    }
    if (jewelry) {
      B(gold, 0.1 * s, 0.108 * s, -0.012 * s, 0.012 * s, shoulderY - 0.17 * s, shoulderY - 0.1 * s, upper) // colgante
      B(gold, -0.012 * s, 0.014 * s, 0.1 * s, 0.112 * s, eyeY - 0.065 * s, eyeY - 0.025 * s, crown) // pendiente
    }
  }

  const GAP = 0.33 // distancia entre los centros de los dos cuerpos
  stand('izquierda', {
    dir: 1, cx: -GAP / 2, s: 1, lift: 0, lean: 5, nod: 3, longHair: false, hasBeard: true, sleeves: 'cortas', jewelry: false, brow: 0.012,
    arms: { elbow: [0.16, 0.26, -0.27], hand: [0.4, 0.1, -0.4] }, // rodea su cintura por detrás
  })
  stand('derecha', {
    dir: -1, cx: GAP / 2, s: 1, lift: 0, lean: 5, nod: 3, longHair: true, hasBeard: false, sleeves: 'sin', jewelry: true, brow: 0.008,
    arms: { elbow: [0.17, 0.3, -0.08], hand: [0.4, 0.1, 0.0] }, // rodea su cuello
  })

  return {
    meshes: [skins.izquierda, skins.derecha, eyes, pants, shoes, hairs.izquierda, hairs.derecha, tops.izquierda, tops.derecha, beard, gold, lips],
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
      mat('labios', LIPS, 0.6),
    ],
  }
}
