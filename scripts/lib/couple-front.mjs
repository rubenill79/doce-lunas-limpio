// La pareja DE PIE y DE FRENTE, sonriendo y abrazados por la cintura, como al llegar de viaje: él a la izquierda y ella a la derecha vistos desde +Z.
// La usa la escena del portal de Sevilla (scripts/build-portal-glb.mjs). El aspecto de cada persona (pelo, piel, ropa) es el de siempre (LOOK, en
// scripts/lib/couple.mjs); aquí solo cambia la pose.
//
// Se dibuja en METROS REALES: los dos miden 1,80 m (el usuario dijo que ella es igual de alta que él). El origen es el centro de la pareja a ras del
// suelo y miran a +Z. `drawStandingFront({ k, offset })` los dibuja ya escalados (`k`) y desplazados (`offset`, en las unidades de salida), como
// `drawStandingKiss`. Además de las mallas devuelve `hands`: dónde quedan (en metros, sin `offset`) la mano de él que arrastra la maleta y la de ella
// que levanta los billetes, para que quien dibuje la escena ponga el asa y los billetes justo ahí.
//
// Cada persona se dibuja con sus ejes locales: lat (a lo ancho, hacia +X), z (hacia delante) e y. Una inclinación en el plano XY es un gesto de
// frente: inclinar el tronco hacia el otro o ladear la cabeza. Los brazos son vigas entre hombro, codo y mano; sus puntos siguen la inclinación del tronco.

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

export function drawStandingFront({ k = 1, offset } = {}) {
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
  const hands = {}

  /**
   * Una persona de pie con el centro del cuerpo en x = cx, mirando a +Z. `lean` inclina el tronco y `tilt` la cabeza (positivo = hacia -X).
   * `arms[q]` (q = -1 el brazo de -X, q = 1 el de +X) da el codo y la mano [lat, z, y respecto al hombro].
   */
  function stand(who, { cx, lean, tilt, longHair, hasBeard, sleeves, jewelry, brow, arms }) {
    const skin = skins[who]
    const hair = hairs[who]
    const top = tops[who]
    /** Caja en coordenadas locales (lat a lo ancho, y arriba, z hacia delante) con giros opcionales */
    const B = (mesh, x0, x1, y0, y1, z0, z1, turns = []) => mesh.tiltedBox(cx + x0, cx + x1, y0, y1, z0, z1, turns)

    const hipY = 0.93
    const shoulderY = hipY + 0.57
    const chinY = shoulderY + 0.07
    const headH = 0.24
    const headTop = chinY + headH
    const upper = [[[cx, hipY], lean]]
    const crown = [[[cx, shoulderY], tilt], ...upper] // la cabeza gira sobre el cuello y luego con todo el tronco
    const place = ([lat, z, y], turns) => turns.reduce(turnPoint, [cx + lat, y, z])

    // Piernas rectas y zapatillas
    for (const side of [-1, 1]) {
      const [x0, x1] = side < 0 ? [-0.115, -0.015] : [0.015, 0.115]
      B(pants, x0, x1, 0.06, hipY + 0.03, -0.075, 0.075)
      B(shoes, x0 - 0.005, x1 + 0.005, 0, 0.08, -0.07, 0.26)
    }

    // Tronco: él con camiseta de manga corta; ella con un top sin mangas (hombros al aire) y pantalón en la cintura
    B(pants, -0.2, 0.2, hipY - 0.02, hipY + 0.1, -0.115, 0.115, upper)
    if (sleeves === 'sin') {
      B(top, -0.16, 0.16, hipY + 0.1, shoulderY - 0.09, -0.1, 0.1, upper)
      B(top, -0.1, 0.1, shoulderY - 0.09, shoulderY, -0.1, 0.1, upper)
      for (const side of [-1, 1]) B(skin, side < 0 ? -0.16 : 0.1, side < 0 ? -0.1 : 0.16, shoulderY - 0.09, shoulderY, -0.1, 0.1, upper)
    } else {
      B(top, -0.2, 0.2, hipY + 0.1, shoulderY, -0.11, 0.11, upper)
    }

    // Brazos: hombro → codo → mano. Con manga corta, la manga cubre la parte de arriba del brazo
    for (const q of [-1, 1]) {
      const shoulder = place([q * (sleeves === 'sin' ? 0.185 : 0.235), 0, shoulderY - 0.05], upper)
      const a = arms[q]
      const elbow = place([a.elbow[0], a.elbow[1], shoulderY + a.elbow[2]], upper)
      const hand = place([a.hand[0], a.hand[1], shoulderY + a.hand[2]], upper)
      beam(skin, shoulder, elbow, 0.085)
      if (sleeves !== 'sin') beam(top, shoulder, lerp(shoulder, elbow, 0.6), 0.115)
      beam(skin, elbow, hand, 0.075)
      beam(skin, lerp(elbow, hand, 0.8), hand, 0.1) // la mano
      hands[`${who}${q}`] = hand
    }

    // Cuello y cabeza de frente: ojos abiertos y cejas, nariz y sonrisa por delante
    B(skin, -0.045, 0.045, shoulderY - 0.01, chinY + 0.02, -0.045, 0.045, crown)
    B(skin, -0.095, 0.095, chinY, headTop, -0.09, 0.1, crown)
    for (const side of [-1, 1]) {
      B(skin, side < 0 ? -0.107 : 0.095, side < 0 ? -0.095 : 0.107, chinY + 0.06, chinY + 0.125, -0.02, 0.04, crown) // orejas
    }
    const eyeY = headTop - 0.42 * headH
    for (const side of [-1, 1]) {
      B(eyes, side < 0 ? -0.058 : 0.026, side < 0 ? -0.026 : 0.058, eyeY, eyeY + 0.03, 0.099, 0.106, crown)
      B(hair, side < 0 ? -0.07 : 0.02, side < 0 ? -0.02 : 0.07, eyeY + 0.045, eyeY + 0.045 + brow, 0.1, 0.108, crown) // cejas
    }
    B(skin, -0.02, 0.02, eyeY - 0.075, eyeY - 0.012, 0.1, 0.13, crown) // nariz
    B(lips, -0.026, 0.026, chinY + 0.055, chinY + 0.067, 0.1, 0.109, crown) // sonrisa: el centro de los labios…
    for (const side of [-1, 1]) B(lips, side < 0 ? -0.044 : 0.026, side < 0 ? -0.026 : 0.044, chinY + 0.062, chinY + 0.075, 0.1, 0.109, crown) // …y las comisuras, más altas

    // Barba corta (mandíbula, barbilla y mejillas bajas) y bigote, o en ella la melena larga que cae por detrás y por delante de los hombros
    if (hasBeard) {
      B(beard, -0.098, 0.098, chinY - 0.002, chinY + 0.052, -0.09, 0.103, crown)
      for (const side of [-1, 1]) B(beard, side < 0 ? -0.098 : 0.06, side < 0 ? -0.06 : 0.098, chinY + 0.052, chinY + 0.1, -0.09, 0.103, crown)
      B(beard, -0.04, 0.04, chinY + 0.082, chinY + 0.094, 0.1, 0.108, crown)
    }
    B(hair, -0.1, 0.1, headTop - 0.035, headTop + 0.025, -0.1, 0.1, crown) // casquete
    if (longHair) {
      for (const side of [-1, 1]) B(hair, side < 0 ? -0.1 : 0.018, side < 0 ? -0.018 : 0.1, headTop - 0.075, headTop - 0.03, 0.085, 0.103, crown) // flequillo con raya en medio
      B(hair, -0.1, 0.1, shoulderY, headTop, -0.135, -0.08, crown) // melena por detrás…
      B(hair, -0.11, 0.11, shoulderY - 0.3, shoulderY, -0.135, -0.08, upper) // …hasta media espalda
      for (const side of [-1, 1]) {
        const [x0, x1] = side < 0 ? [-0.13, -0.09] : [0.09, 0.13]
        B(hair, x0, x1, shoulderY, headTop - 0.03, -0.12, 0.05, crown) // a los lados de la cara
        B(hair, side < 0 ? -0.135 : 0.075, side < 0 ? -0.075 : 0.135, shoulderY - 0.22, shoulderY, -0.12, 0.112, upper) // sobre los hombros y el pecho
      }
    } else {
      B(hair, -0.1, 0.1, headTop - 0.1, headTop, -0.104, -0.07, crown) // nuca
      for (const side of [-1, 1]) B(hair, side < 0 ? -0.1 : 0.09, side < 0 ? -0.09 : 0.1, headTop - 0.1, headTop, -0.1, 0.0, crown) // patillas
    }
    if (jewelry) {
      B(gold, -0.012, 0.012, shoulderY - 0.17, shoulderY - 0.1, 0.098, 0.108, upper) // colgante
      for (const side of [-1, 1]) B(gold, side < 0 ? -0.112 : 0.1, side < 0 ? -0.1 : 0.112, eyeY - 0.07, eyeY - 0.025, 0.0, 0.026, crown) // pendientes
    }
  }

  const GAP = 0.52 // distancia entre los centros de los dos cuerpos
  // Él: la mano de fuera agarra el asa de su maleta; la de dentro rodea la cintura de ella por detrás
  stand('izquierda', {
    cx: -GAP / 2, lean: -3, tilt: -5, longHair: false, hasBeard: true, sleeves: 'cortas', jewelry: false, brow: 0.012,
    arms: {
      [-1]: { elbow: [-0.47, 0.0, -0.3], hand: [-0.62, 0.05, -0.55] },
      [1]: { elbow: [0.44, -0.15, -0.27], hand: [0.74, -0.12, -0.44] },
    },
  })
  // Ella: la mano de dentro rodea su cintura (por detrás del brazo de él) y la de fuera levanta los billetes
  stand('derecha', {
    cx: GAP / 2, lean: 3, tilt: 12, longHair: true, hasBeard: false, sleeves: 'sin', jewelry: true, brow: 0.008,
    arms: {
      [-1]: { elbow: [-0.38, -0.2, -0.27], hand: [-0.72, -0.18, -0.44] },
      [1]: { elbow: [0.36, 0.08, -0.27], hand: [0.42, 0.18, -0.02] },
    },
  })

  return {
    hands: { maleta: hands['izquierda-1'], billetes: hands['derecha1'] },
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
