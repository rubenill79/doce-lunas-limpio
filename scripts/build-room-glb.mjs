// Genera public/models/room.glb: la habitación del usuario (recuerdo 3), abierta por delante para pegarla a la fachada de un
// edificio, como un corte al interior. Está hecha a partir de una foto de la habitación real: escritorio en L de roble con
// monitor curvo, monitor vertical y teclado con luces, silla negra, ventana con cortinas rosas, cama con cabecero azul y
// edredón gris, alfombra de triángulos, cajonera, pesas, el cohete de LEGO y la lámpara redonda del techo.
// Sin dependencias: escribe el glTF binario a mano (ver scripts/lib/glb.mjs).
//
// Uso:  node scripts/build-room-glb.mjs
//
// Se dibuja en METROS REALES (3 × 4 × 2,5 m, medidas aproximadas a ojo desde la foto) y se exporta a 1/5 (SCALE_FACTOR): los
// recuerdos se colocan a escala 5, que es el mínimo del editor, y así a escala 5 la habitación sale a tamaño real.
//
// Ejes del modelo: Y arriba, +X a la derecha viendo la habitación de frente, el frente abierto mira a +Z.
// Origen: centro de la pared del fondo, a ras del suelo (la cara exterior de esa pared es z = 0). Al
// colocarlo en el mapa, las coordenadas son las de la fachada y la habitación sobresale hacia fuera; con el
// giro 0 el frente mira al sur. La elevación del editor es la altura del suelo sobre el terreno.
// Visto de frente (como en la foto, desde la puerta): a la izquierda el escritorio, al fondo la ventana, a la derecha la cama.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Mesh, buildGlb, mat } from './lib/glb.mjs'

const OUT = fileURLToPath(new URL('../public/models/room.glb', import.meta.url))

const SCALE_FACTOR = 1 / 5

// --- Medidas de la caja (m) ---
const W = 3.0 // ancho: x ∈ [-1,5, 1,5]
const D = 4.0 // fondo: z ∈ [0, 4]
const H = 2.5 // altura libre
const T = 0.12 // grosor de las paredes
const X = W / 2 // pared derecha en +X, izquierda en -X
const IN = X - T // cara interior de las paredes laterales
const Z0 = T // cara interior de la pared del fondo
const DESK_Y = 0.74 // altura del tablero del escritorio

/** Un material = una malla. Cada una dibuja en metros y se exporta con SCALE_FACTOR. */
const parts = {}
const part = (name, color, rough = 0.8, emissive) => {
  parts[name] = { mesh: new Mesh(SCALE_FACTOR), material: mat(name, color, rough, emissive) }
  return parts[name].mesh
}

// Cascarón
const walls = part('paredes', [0.93, 0.89, 0.8])
const floor = part('suelo', [0.82, 0.83, 0.82], 0.5)
const ceiling = part('techo', [0.95, 0.92, 0.86])
const trim = part('marco', [0.96, 0.95, 0.92], 0.6)
// Muebles
const oak = part('roble', [0.8, 0.62, 0.4], 0.7)
const beech = part('haya', [0.87, 0.69, 0.45], 0.7)
const blue = part('azul-cama', [0.17, 0.36, 0.74], 0.6)
const metal = part('metal', [0.7, 0.72, 0.75], 0.4)
const black = part('negro', [0.1, 0.1, 0.11], 0.6)
const darkGrey = part('gris-oscuro', [0.26, 0.27, 0.3], 0.6)
const radiator = part('radiador', [0.95, 0.95, 0.95], 0.5)
// Cama
const sheet = part('sabana', [0.88, 0.9, 0.93])
const quilt = part('edredon', [0.55, 0.56, 0.6], 0.95)
const plush = part('peluche', [0.9, 0.82, 0.68], 0.95)
// Ventana
const glass = part('cristal', [0.55, 0.7, 0.85], 0.2, [0.12, 0.2, 0.3])
const blind = part('persiana', [0.82, 0.84, 0.86])
const curtain = part('cortina', [0.8, 0.54, 0.52], 0.95)
const curtainShade = part('cortina-sombra', [0.7, 0.45, 0.44], 0.95)
// Alfombra
const rugLight = part('alfombra-clara', [0.8, 0.8, 0.8], 0.95)
const rugMid = part('alfombra-media', [0.56, 0.56, 0.58], 0.95)
const rugDark = part('alfombra-oscura', [0.33, 0.33, 0.35], 0.95)
// Pantallas y luces
const screenBlue = part('pantalla-azul', [0.3, 0.5, 0.95], 0.4, [0.22, 0.4, 0.85])
const screenWhite = part('pantalla-texto', [0.88, 0.92, 1], 0.4, [0.5, 0.55, 0.65])
const textLine = part('texto', [0.2, 0.25, 0.42], 0.5)
const rgbRed = part('rgb-rojo', [1, 0.2, 0.25], 0.4, [0.9, 0.1, 0.15])
const rgbYellow = part('rgb-amarillo', [1, 0.85, 0.2], 0.4, [0.9, 0.7, 0.1])
const rgbGreen = part('rgb-verde', [0.2, 1, 0.5], 0.4, [0.1, 0.9, 0.35])
const rgbBlue = part('rgb-azul', [0.25, 0.45, 1], 0.4, [0.15, 0.3, 0.95])
const lampLight = part('lampara', [0.95, 0.85, 0.65], 0.6, [0.8, 0.62, 0.3])
// Cosas de la estantería y de encima
const legoBlue = part('lego-azul', [0.2, 0.38, 0.75])
const legoGrey = part('lego-gris', [0.6, 0.62, 0.66])
const rocketWhite = part('cohete-blanco', [0.95, 0.95, 0.95], 0.5)
const rocketOrange = part('cohete-naranja', [0.92, 0.5, 0.15], 0.5)
const towerGrey = part('torre', [0.5, 0.52, 0.56])
const yellow = part('amarillo', [0.95, 0.8, 0.2])
const green = part('verde', [0.15, 0.6, 0.5])
const orange = part('naranja', [0.92, 0.5, 0.15])
const redToy = part('rojo', [0.78, 0.22, 0.2])
const paper = part('papel', [0.96, 0.95, 0.9])
const frameGreen = part('marco-verde', [0.2, 0.6, 0.45])
const frameYellow = part('marco-amarillo', [0.9, 0.78, 0.3])
const frameBlue = part('marco-azul', [0.2, 0.4, 0.65])

// --- Herramientas ---
const rad = (deg) => (deg * Math.PI) / 180

/** Pasa de coordenadas locales (lx, lz) de una pieza girada `deg` grados alrededor de la vertical, centrada en (cx, cz), a (x, z). */
const frameOf = (cx, cz, deg = 0) => {
  const c = Math.cos(rad(deg))
  const s = Math.sin(rad(deg))
  return (lx, lz) => [cx + lx * c - lz * s, cz + lx * s + lz * c]
}

/** Caja girada alrededor de la vertical: (cx, cz) es su centro y hx, hz sus medios lados en los ejes locales X y Z. */
function yBox(mesh, cx, cz, hx, hz, y0, y1, deg = 0) {
  const at = frameOf(cx, cz, deg)
  const p = (lx, lz, y) => {
    const [x, z] = at(lx, lz)
    return [x, y, z]
  }
  const points = [p(-hx, -hz, y0), p(hx, -hz, y0), p(hx, hz, y0), p(-hx, hz, y0), p(-hx, -hz, y1), p(hx, -hz, y1), p(hx, hz, y1), p(-hx, hz, y1)]
  mesh.solid(points, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
}

/** Cilindro vertical de `n` lados (n par): los lados son cuadriláteros y las tapas se parten en abanico. */
function cyl(mesh, cx, cz, r, y0, y1, n = 10) {
  const ring = (y) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), y, cz + r * Math.sin((i / n) * Math.PI * 2)])
  const points = [...ring(y0), ...ring(y1)]
  const faces = []
  for (let i = 0; i < n; i++) faces.push([i, (i + 1) % n, n + ((i + 1) % n), n + i])
  for (const base of [0, n]) for (let k = 1; k < n - 1; k += 2) faces.push([base, base + k, base + k + 1, base + k + 2])
  mesh.solid(points, faces)
}

/** Triángulo plano a la altura y, con los puntos [x, z] en el orden que da la normal hacia arriba. El cuarto vértice del cuadrilátero
 * se saca medio centímetro del lado c–a para que no salga un triángulo degenerado (no se nota). */
function flatTriangle(mesh, y, a, b, c) {
  const mx = (a[0] + c[0]) / 2
  const mz = (a[1] + c[1]) / 2
  const d = [mx - (b[0] - mx) * 0.006, mz - (b[1] - mz) * 0.006]
  mesh.quad([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [d[0], y, d[1]])
}

// --- Cascarón: suelo y techo sobresalen 10 cm, paredes a los lados y al fondo, marco blanco en el frente ---
floor.box(-X - 0.1, X + 0.1, -0.16, 0, 0, D + 0.1)
ceiling.box(-X - 0.1, X + 0.1, H, H + 0.16, 0, D + 0.1)
walls.box(-X, X, 0, H, 0, T) // fondo (su cara exterior es la fachada del edificio)
walls.box(-X, -IN, 0, H, 0, D) // izquierda
walls.box(IN, X, 0, H, 0, D) // derecha
trim.box(-X - 0.1, X + 0.1, H - 0.08, H + 0.16, D, D + 0.1) // dintel
trim.box(-X - 0.1, X + 0.1, -0.16, 0.06, D, D + 0.1) // borde del suelo
trim.box(-X - 0.1, -IN + 0.06, 0, H, D, D + 0.1) // jamba izquierda
trim.box(IN - 0.06, X + 0.1, 0, H, D, D + 0.1) // jamba derecha

// --- Lámpara redonda del techo ---
cyl(lampLight, 0, 2.0, 0.23, H - 0.16, H, 12)

// --- Alfombra de triángulos grises (3 × 5 casillas, cada una partida en dos triángulos) ---
{
  const RUG = { x0: -0.85, x1: 0.7, z0: 1.3, z1: 3.5 }
  rugLight.box(RUG.x0, RUG.x1, 0, 0.01, RUG.z0, RUG.z1)
  const cols = 3
  const rows = 5
  const cw = (RUG.x1 - RUG.x0) / cols
  const rh = (RUG.z1 - RUG.z0) / rows
  const shades = [rugDark, rugMid, rugLight]
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const xa = RUG.x0 + c * cw
      const xb = xa + cw
      const za = RUG.z0 + r * rh
      const zb = za + rh
      const y = 0.011
      if ((r + c) % 2 === 0) {
        flatTriangle(shades[(r + c) % 3], y, [xa, za], [xa, zb], [xb, zb])
        flatTriangle(shades[(r + c + 1) % 3], y, [xa, za], [xb, zb], [xb, za])
      } else {
        flatTriangle(shades[(r + c) % 3], y, [xa, za], [xa, zb], [xb, za])
        flatTriangle(shades[(r + c + 2) % 3], y, [xa, zb], [xb, zb], [xb, za])
      }
    }
  }
}

// --- Escritorio en L de roble: un brazo largo contra la pared izquierda y otro bajo la ventana, hasta la cama ---
const LEFT = { x0: -IN, x1: -IN + 0.66, z0: Z0, z1: 3.1 } // brazo izquierdo (incluye la esquina)
oak.box(LEFT.x0, LEFT.x1, DESK_Y - 0.04, DESK_Y, LEFT.z0, LEFT.z1) // tablero
oak.box(LEFT.x1 - 0.04, LEFT.x1, 0, DESK_Y - 0.04, 0.75, LEFT.z1) // panel hacia la habitación
oak.box(LEFT.x1, 0.43, DESK_Y - 0.04, DESK_Y, Z0, 0.75) // tablero bajo la ventana
oak.box(-0.76, -0.72, 0, DESK_Y - 0.04, Z0, 0.75) // pata de la esquina
oak.box(0.0, 0.43, 0, DESK_Y - 0.04, Z0, 0.75) // cajonera junto a la cama
black.box(0.02, 0.41, 0.4, 0.43, 0.75, 0.756) // junta de la puerta
darkGrey.box(0.2, 0.25, 0.45, 0.5, 0.75, 0.77) // tirador
radiator.box(-0.62, 0.12, 0.08, 0.58, Z0 + 0.01, Z0 + 0.09) // radiador bajo la ventana
for (let i = 0; i < 9; i++) darkGrey.box(-0.6 + i * 0.08, -0.57 + i * 0.08, 0.1, 0.56, Z0 + 0.09, Z0 + 0.095)
// zapatos y cosas bajo el escritorio
black.box(-1.3, -1.05, 0, 0.1, 0.25, 0.6)
darkGrey.box(-1.0, -0.82, 0, 0.09, 0.3, 0.6)
rocketWhite.box(-0.55, -0.35, 0, 0.1, 0.35, 0.65)

// --- Estantería alta sobre el escritorio, en la esquina del fondo ---
{
  const S = { x0: -1.3, x1: -0.88, z0: Z0, z1: 0.44, top: 2.0 }
  oak.box(S.x0, S.x0 + 0.04, DESK_Y, S.top, S.z0, S.z1)
  oak.box(S.x1 - 0.04, S.x1, DESK_Y, S.top, S.z0, S.z1)
  for (const y of [DESK_Y, 1.14, 1.54, S.top - 0.03]) oak.box(S.x0, S.x1, y, y + 0.03, S.z0, S.z1)
  black.box(-1.25, -0.95, 1.17, 1.38, 0.2, 0.4) // bolsa negra
  frameYellow.box(-1.2, -1.07, 1.57, 1.77, 0.3, 0.34) // foto enmarcada
  paper.box(-1.185, -1.085, 1.59, 1.75, 0.34, 0.345)
  redToy.box(-1.0, -0.93, 1.57, 1.65, 0.28, 0.36)
  legoBlue.box(-1.22, -1.15, 0.77, 0.9, 0.25, 0.33) // figuras en la balda de abajo
  yellow.box(-1.1, -1.03, 0.77, 0.85, 0.25, 0.33)
}

// --- Armario colgado en la pared izquierda, con el castillo de LEGO encima ---
{
  oak.box(-IN, -IN + 0.34, 1.45, 2.05, 0.62, 1.32)
  darkGrey.box(-IN + 0.34, -IN + 0.345, 1.52, 1.98, 0.7, 1.12) // hueco abierto
  oak.box(-IN + 0.34, -IN + 0.35, 1.5, 2.0, 1.14, 1.3) // puerta
  legoGrey.box(-IN + 0.02, -IN + 0.3, 2.05, 2.15, 0.72, 1.22)
  for (const z of [0.72, 1.0, 1.1]) legoBlue.box(-IN + 0.04, -IN + 0.16, 2.15, 2.42, z, z + 0.1)
  legoBlue.box(-IN + 0.04, -IN + 0.3, 2.15, 2.28, 0.72, 1.22)
}

// --- Riel con ganchos en la pared izquierda, con cosas colgadas ---
beech.box(-IN, -IN + 0.03, 1.08, 1.14, 1.4, 2.9)
for (const [z, h, color] of [[1.5, 0.18, black], [1.7, 0.14, darkGrey], [1.95, 0.2, black], [2.2, 0.15, blue], [2.5, 0.18, black], [2.75, 0.14, darkGrey]]) {
  color.box(-IN + 0.03, -IN + 0.09, 1.08 - h, 1.1, z, z + 0.1)
}

// --- Monitores: uno curvo y ancho, y otro vertical con código, mirando a la silla ---
{
  /** Monitor de panel delgado de ancho `wide`, en (cx, cz) y girado `deg`. Mira a +X (local): la pantalla va delante del cuerpo. */
  const monitor = (cx, cz, wide, tall, y0, deg, screen, lines = false) => {
    yBox(black, cx, cz, 0.02, wide / 2, y0, y0 + tall, deg)
    const at = frameOf(cx, cz, deg)
    const [sx, sz] = at(0.0215, 0)
    yBox(screen, sx, sz, 0.002, wide / 2 - 0.015, y0 + 0.014, y0 + tall - 0.014, deg)
    if (lines) {
      // líneas de código: franjas oscuras de distinto largo
      const lineCount = 11
      for (let i = 0; i < lineCount; i++) {
        const w = 0.12 + ((i * 7) % 5) * 0.025
        const [lx, lz] = at(0.0225, wide / 2 - 0.035 - w / 2)
        yBox(textLine, lx, lz, 0.0015, w / 2, y0 + tall - 0.05 - i * 0.04, y0 + tall - 0.036 - i * 0.04, deg)
      }
    }
  }
  // curvo: tres tramos que se cierran hacia quien se sienta
  const CZ = 2.0
  monitor(-1.2 + 0.035, CZ - 0.28, 0.29, 0.38, 0.86, 14, screenBlue)
  monitor(-1.2, CZ, 0.28, 0.38, 0.86, 0, screenBlue)
  monitor(-1.2 + 0.035, CZ + 0.28, 0.29, 0.38, 0.86, -14, screenBlue)
  black.box(-1.23, -1.19, DESK_Y, 0.86, CZ - 0.02, CZ + 0.02) // pie
  darkGrey.box(-1.31, -1.1, DESK_Y, DESK_Y + 0.012, CZ - 0.12, CZ + 0.12)
  // vertical
  monitor(-1.2, 1.2, 0.34, 0.58, 0.88, 10, screenWhite, true)
  black.box(-1.23, -1.19, DESK_Y, 0.88, 1.18, 1.22)
  darkGrey.box(-1.31, -1.1, DESK_Y, DESK_Y + 0.012, 1.1, 1.3)
}

// --- Silla negra de oficina con reposacabezas, de espaldas a la habitación y mirando al escritorio, algo girada ---
{
  const CX = -0.2
  const CZ = 1.9
  const DEG = -12
  const at = frameOf(CX, CZ, DEG)
  /** Caja en coordenadas de la silla: lx hacia el respaldo (+X cuando DEG = 0), lz hacia un lado. */
  const part3 = (mesh, lx0, lx1, lz0, lz1, y0, y1) => {
    const [gx, gz] = at((lx0 + lx1) / 2, (lz0 + lz1) / 2)
    yBox(mesh, gx, gz, (lx1 - lx0) / 2, (lz1 - lz0) / 2, y0, y1, DEG)
  }
  part3(black, -0.25, 0.25, -0.25, 0.25, 0.45, 0.53) // asiento
  part3(black, 0.21, 0.26, -0.24, 0.24, 0.55, 1.05) // respaldo de malla
  part3(black, 0.22, 0.25, -0.03, 0.03, 1.05, 1.1) // cuello
  part3(black, 0.2, 0.25, -0.11, 0.11, 1.1, 1.28) // reposacabezas
  for (const side of [-1, 1]) {
    part3(black, 0.08, 0.12, side * 0.27 - 0.02, side * 0.27 + 0.02, 0.53, 0.66) // poste del reposabrazos
    part3(black, -0.12, 0.22, side * 0.27 - 0.025, side * 0.27 + 0.025, 0.66, 0.69) // reposabrazos
  }
  part3(darkGrey, -0.03, 0.03, -0.03, 0.03, 0.12, 0.45) // columna
  // base de cinco patas con su ruedecilla
  for (let i = 0; i < 5; i++) {
    const angle = DEG + i * 72
    const [lx, lz] = [Math.cos(rad(angle)), Math.sin(rad(angle))]
    yBox(black, CX + lx * 0.15, CZ + lz * 0.15, 0.15, 0.022, 0.07, 0.11, angle)
    yBox(black, CX + lx * 0.3, CZ + lz * 0.3, 0.025, 0.025, 0, 0.07, 0)
  }
}

// --- Alfombrilla grande con borde de luz, teclado con luces de colores y ratón ---
rgbGreen.box(-1.04, -0.75, DESK_Y, DESK_Y + 0.002, 1.55, 2.56) // borde luminoso
black.box(-1.03, -0.76, DESK_Y + 0.002, DESK_Y + 0.008, 1.56, 2.55)
darkGrey.box(-0.96, -0.8, DESK_Y + 0.008, DESK_Y + 0.03, 1.75, 2.22) // teclado
for (const [x, led] of [[-0.94, rgbRed], [-0.905, rgbYellow], [-0.87, rgbGreen], [-0.835, rgbBlue]]) led.box(x, x + 0.028, DESK_Y + 0.03, DESK_Y + 0.034, 1.77, 2.2)
black.box(-0.93, -0.86, DESK_Y + 0.008, DESK_Y + 0.03, 2.32, 2.4) // ratón
yellow.box(-1.01, -0.98, DESK_Y + 0.008, DESK_Y + 0.03, 2.2, 2.42) // plátano

// --- Cohete de LEGO con su torre, sobre el escritorio junto a la cama ---
towerGrey.box(0.14, 0.34, DESK_Y, DESK_Y + 0.03, 0.25, 0.5) // base
towerGrey.box(0.16, 0.2, DESK_Y + 0.03, DESK_Y + 0.52, 0.25, 0.29)
towerGrey.box(0.16, 0.2, DESK_Y + 0.03, DESK_Y + 0.52, 0.46, 0.5)
rocketOrange.box(0.24, 0.31, DESK_Y + 0.06, DESK_Y + 0.46, 0.33, 0.42)
rocketWhite.box(0.255, 0.295, DESK_Y + 0.46, DESK_Y + 0.5, 0.36, 0.39)
rocketWhite.box(0.22, 0.24, DESK_Y + 0.06, DESK_Y + 0.4, 0.34, 0.41) // cohetes laterales
rocketWhite.box(0.31, 0.33, DESK_Y + 0.06, DESK_Y + 0.4, 0.34, 0.41)

// --- Ventana en la pared del fondo, con cortinas rosas ---
{
  const WX0 = -0.75
  const WX1 = 0.15
  trim.box(WX0, WX1, 1.0, 2.05, Z0, Z0 + 0.04)
  glass.box(WX0 + 0.05, WX1 - 0.05, 1.05, 2.0, Z0 + 0.04, Z0 + 0.055)
  blind.box(WX0 + 0.05, WX1 - 0.05, 1.85, 2.0, Z0 + 0.055, Z0 + 0.08) // persiana a medio bajar
  trim.box(-0.98, 0.38, 2.1, 2.13, 0.17, 0.2) // barra de la cortina
  // cada cortina son tres franjas con distinta profundidad, para que parezca que cae en pliegues
  for (const [x0, x1] of [[-0.82, -0.37], [-0.23, 0.22]]) {
    const strip = (x1 - x0) / 3
    for (let i = 0; i < 3; i++) (i === 1 ? curtainShade : curtain).box(x0 + i * strip, x0 + (i + 1) * strip, 0.8, 2.12, i === 1 ? 0.18 : 0.16, i === 1 ? 0.22 : 0.2)
  }
}

// --- Diplomas enmarcados en la pared del fondo, sobre la cama ---
for (const [y, frame] of [[1.9, frameGreen], [1.56, frameYellow], [1.22, frameBlue]]) {
  frame.box(0.55, 0.83, y, y + 0.28, Z0, Z0 + 0.03)
  paper.box(0.58, 0.8, y + 0.03, y + 0.25, Z0 + 0.03, Z0 + 0.035)
}

// --- Cama de 90: cajonera azul con canto de madera, cabecero azul, edredón gris y un peluche ---
{
  const BED = { x0: IN - 0.95, x1: IN, z1: 2.12 }
  blue.box(BED.x0, BED.x1, 0.08, 0.34, Z0, BED.z1) // cajonera
  beech.box(BED.x0, BED.x1, 0.34, 0.4, Z0, BED.z1) // canto de madera
  metal.box(BED.x0 - 0.012, BED.x0, 0.19, 0.22, 0.85, 1.3) // tiradores de los cajones
  metal.box(BED.x0 - 0.012, BED.x0, 0.19, 0.22, 1.45, 1.9)
  sheet.box(BED.x0 + 0.03, BED.x1 - 0.02, 0.4, 0.5, Z0 + 0.05, BED.z1 - 0.04) // colchón con sábana
  sheet.box(BED.x0 + 0.08, BED.x1 - 0.12, 0.5, 0.6, Z0 + 0.06, 0.5) // almohada
  quilt.box(BED.x0 + 0.015, BED.x1 - 0.01, 0.5, 0.57, 0.62, BED.z1 - 0.01) // edredón
  plush.box(0.55, 0.7, 0.6, 0.72, 0.2, 0.32)
  blue.box(BED.x0, BED.x1, 0.34, 0.86, Z0, Z0 + 0.06) // cabecero redondeado: dos cuerpos
  blue.box(BED.x0 + 0.12, BED.x1 - 0.12, 0.86, 0.93, Z0, Z0 + 0.06)
  beech.box(BED.x0, BED.x1, 0.1, 0.62, BED.z1 - 0.06, BED.z1) // pie de madera
}

// --- Pesas sobre un taburete amarillo, escalón verde y mancuerna, a los pies de la cama ---
yellow.box(0.58, 0.95, 0, 0.3, 2.3, 2.62)
cyl(black, 0.76, 2.46, 0.19, 0.3, 0.52, 10)
green.box(0.44, 0.9, 0.02, 0.5, 2.14, 2.2)
black.box(0.58, 0.95, 0.05, 0.1, 3.6, 3.7) // mancuerna: barra y dos discos
black.box(0.6, 0.66, 0, 0.17, 3.55, 3.75)
black.box(0.87, 0.93, 0, 0.17, 3.55, 3.75)

// --- Cajonera de roble contra la pared derecha, con dos cochecitos encima ---
oak.box(IN - 0.45, IN, 0, 0.95, 2.8, 3.55)
for (const y0 of [0.06, 0.37, 0.68]) {
  beech.box(IN - 0.465, IN - 0.45, y0, y0 + 0.24, 2.85, 3.5)
  darkGrey.box(IN - 0.48, IN - 0.465, y0 + 0.1, y0 + 0.13, 3.1, 3.25)
}
orange.box(IN - 0.35, IN - 0.15, 0.95, 1.01, 2.95, 3.12)
black.box(IN - 0.35, IN - 0.15, 0.95, 1.01, 3.22, 3.4)

const used = Object.values(parts).filter((p) => p.mesh.indices.length > 0)
const glb = buildGlb('habitacion', used.map((p) => p.mesh), used.map((p) => p.material), 'doce-recuerdos build-room-glb')
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, glb)
const triangles = used.reduce((sum, p) => sum + p.mesh.indices.length / 3, 0)
console.log(`room.glb ${glb.length} bytes, ${triangles} triángulos, ${used.length} materiales → ${OUT}`)
