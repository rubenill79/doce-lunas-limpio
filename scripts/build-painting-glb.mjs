// Genera public/models/painting.glb: «El beso», un cuadro de píxeles de los dos dándose un beso bajo la luna (sacado de la foto que eligió el
// usuario: ella a la izquierda con el pelo recogido y un top de flores; él a la derecha con flequillo y barba corta), con marco
// dorado, placa y luz de museo, sobre un caballete y una peana de piedra. Es el modelo del recuerdo 5 (Museo del Prado):
// el mapa ya dibuja el edificio real con todo detalle, así que el modelo es lo que uno se lleva del museo: un cuadro.
// Sin dependencias: escribe el glTF binario a mano (ver scripts/lib/glb.mjs).
//
// Uso:  node scripts/build-painting-glb.mjs [--png ruta.png [--crop x0,y0,x1,y1] [--zoom n]]
//       (--png vuelca además el cuadro ampliado como imagen, para retocarlo sin abrir el mapa; --crop en unidades de dibujo, 64 × 48)
//
// Se dibuja en METROS REALES y se exporta a 1/5 (SCALE_FACTOR): los recuerdos se colocan a escala 5, que es el mínimo del
// editor, y así a escala 5 mide lo dibujado. Es un cuadro de tamaño monumental a propósito (lienzo de 4,8 × 3,6 m, 6,3 m
// con la luz): en el mapa, un cuadro de tamaño real (1 m) no se vería.
//
// Ejes del modelo: Y arriba, +X a la derecha viendo el cuadro de frente, la cara del cuadro mira a +Z (al sur con giro 0).
// Origen: centro del lienzo en planta, en el suelo (la peana se extiende sobre todo hacia atrás, donde están las patas).
//
// El lienzo es una cuadrícula de 96 × 72 píxeles. Se pinta como formas (polígonos, elipses y trazos, en unidades de 64 × 48)
// y se vuelca a celdas; las celdas contiguas del mismo color se fusionan en rectángulos.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync, crc32 } from 'node:zlib'
import { Mesh, buildGlb, mat } from './lib/glb.mjs'

const OUT = fileURLToPath(new URL('../public/models/painting.glb', import.meta.url))
const SCALE_FACTOR = 1 / 5

// --- Color: se escribe en sRGB (#rrggbb) y glTF lo quiere lineal ---
const lin = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
}
const mul = (rgb, k) => rgb.map((c) => c * k)

// =====================================================================================================================
// El cuadro
// =====================================================================================================================
// Se dibuja en unidades de dibujo (64 × 48, una unidad = 7,5 cm de lienzo) y se vuelca a una cuadrícula de S celdas por unidad:
// así las formas (caras, pelo, barba) no dependen del tamaño del píxel y se puede afinar la resolución sin rehacerlas.
// Encuadre: el cuadro enseña solo una ventana del dibujo, de 96 x 72 celdas, para que las caras llenen el lienzo. S celdas por unidad
// y (X0, Y0) = esquina de la ventana en unidades de dibujo. X0 esta elegido para que la raya x = 32 entre las dos caras caiga justo en
// el borde de una celda (la 45).
const S = 2.6
const X0 = 32 - 45 / S
const Y0 = 8.2
const S0 = 1.5 // rejilla antigua (contornos de las caras fila a fila)
const W = 96
const H = 72
const vy = (v) => v / S + Y0 // fila de celdas -> unidades de dibujo
const grid = Array.from({ length: H }, () => Array(W).fill(null))

const C = {
  nav1: '#141a3c', nav2: '#1b2350', nav3: '#222a5c',
  haloOut: '#5b64a8', haloIn: '#9aa0d2', moon: '#f3ecd9',
  star: '#f7e9b8',
  skinH: '#e3b08a', skinHs: '#c68f6a', skinHd: '#b27a58', // él: piel, sombra y sombra honda
  skinE: '#c58a5c', skinEs: '#a86d44', skinEl: '#d49a68', // ella
  hairH: '#3a2a22', hairHl: '#5a4033', beardL: '#6b5244', beardD: '#47362c', // pelo, brillo, barba (borde difuminado y centro)
  hairE: '#17121a', hairEl: '#3a2e3e',
  lipsH: '#b4504d', lipsE: '#c9606a', lipsHd: '#8c3a3b', lipsEd: '#a64a56', lipsHi: '#e8949a', mouth: '#5e2430', eye: '#1d1418', blush: '#d98a6c', gold: '#e8b93f', goldHi: '#ffe08a',
  tee: '#efece3', teeShade: '#d6d0c2', teeRib: '#e2ddcf',
  top: '#f3f0e9', flower: '#4d72b6', // top blanco con florecitas azules
  hairFade: '#5f4a3e', // degradado del pelo de él
  heart1: '#e8647a', heart2: '#f4a0b0',
}

/** ¿El punto (x, y) cae dentro del polígono? */
function inPoly(x, y, pts) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
/** Rellena las celdas cuyo centro (en unidades de dibujo) cumple `test`, dentro de la caja dada (también en unidades). */
function fillWhere(color, [x0, y0, x1, y1], test) {
  for (let v = Math.max(0, Math.floor((y0 - Y0) * S)); v <= Math.min(H - 1, Math.ceil((y1 - Y0) * S)); v++) {
    for (let u = Math.max(0, Math.floor((x0 - X0) * S)); u <= Math.min(W - 1, Math.ceil((x1 - X0) * S)); u++) if (test((u + 0.5) / S + X0, (v + 0.5) / S + Y0)) grid[v][u] = color
  }
}
const boxOf = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]
const poly = (color, pts) => fillWhere(color, boxOf(pts), (x, y) => inPoly(x, y, pts))
/** Elipse, opcionalmente girada `turn` grados. */
function ell(color, cx, cy, rx, ry, turn = 0) {
  const a = (turn * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  const r = Math.max(rx, ry)
  fillWhere(color, [cx - r, cy - r, cx + r, cy + r], (x, y) => {
    const dx = x - cx
    const dy = y - cy
    return ((dx * c + dy * s) / rx) ** 2 + ((-dx * s + dy * c) / ry) ** 2 <= 1
  })
}
const rect = (color, x0, y0, x1, y1) => fillWhere(color, [x0, y0, x1, y1], (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1)
/** Trazo de grosor `t` entre dos puntos. */
function line(color, x0, y0, x1, y1, t) {
  const len = Math.hypot(x1 - x0, y1 - y0)
  const nx = (-(y1 - y0) / len) * (t / 2)
  const ny = ((x1 - x0) / len) * (t / 2)
  poly(color, [[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]])
}
/** Corazón de píxeles con su esquina en la celda (u, v): a este tamaño las elipses se fusionan, así que va por rejilla. */
function pixelHeart(color, u0, v0, size) {
  const rows = size === 'big' ? ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'] : ['.X.X.', 'XXXXX', '.XXX.', '..X..']
  rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'X') grid[v0 + r][u0 + c] = color }))
}
/** Una sola celda, dada en unidades de dibujo. */
const dot = (color, x, y) => { const v = Math.floor((y - Y0) * S); const u = Math.floor((x - X0) * S); if (grid[v]?.[u] !== undefined) grid[v][u] = color }
/** Caja en unidades de dibujo ajustada a celdas enteras (minimo una): para los rasgos de la cara, que van a pixel. */
const pbox = (color, x0, y0, x1, y1) => {
  const u0 = Math.round((x0 - X0) * S)
  const v0 = Math.round((y0 - Y0) * S)
  const u1 = Math.max(u0 + 1, Math.round((x1 - X0) * S))
  const v1 = Math.max(v0 + 1, Math.round((y1 - Y0) * S))
  for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) if (grid[v]?.[u] !== undefined) grid[v][u] = color
}
/** Cambia de color las celdas de `from` que cumplan `when(u, v)` (índices de celda): sirve para tramas (punto de media, ganchillo). */
const retint = (from, to, when) => { for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) if (grid[v][u] === from && when(u, v)) grid[v][u] = to }

function paintPicture() {
  // --- Fondo: noche con luna y estrellas ---
  rect(C.nav1, 0, 0, 64, 15)
  rect(C.nav2, 0, 15, 64, 24)
  rect(C.nav3, 0, 24, 64, 48)
  ell(C.haloOut, 33, 19.5, 14.2, 14.2)
  ell(C.haloIn, 33, 19.5, 12.9, 12.9)
  ell(C.moon, 33, 19.5, 11.7, 11.7)
  for (const [x, y] of [[16, 10], [19.5, 13], [17, 18], [16, 25], [22, 8.8], [26, 8.8], [40, 8.8], [45, 10.5], [49, 9], [50.6, 17], [49.6, 23.5], [16.8, 31], [50, 29], [23, 33], [45, 33]]) dot(C.star, x, y)
  for (const [x, y] of [[50.4, 14], [17.2, 21.8]]) {
    // Destello en cruz, de una celda de grosor
    const u = Math.floor((x - X0) * S)
    const v = Math.floor((y - Y0) * S)
    for (const [du, dv] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, 1], [0, -2], [0, 2]]) if (grid[v + dv]?.[u + du] !== undefined) grid[v + dv][u + du] = C.star
  }
  pixelHeart(C.heart1, 5, 4, 'big')
  pixelHeart(C.heart2, 80, 8, 'big')
  pixelHeart(C.heart1, 84, 46, 'small')

  // --- Ella: el pelo va recogido y solo asoma por detrás del cuello ---
  poly(C.hairE, [[40.6, 23], [44.6, 23], [44.8, 26.6], [43.4, 27.8], [41.4, 26]])

  // --- Él: camiseta blanca de punto y hombros ---
  poly(C.tee, [[24, 27.5], [30, 27.5], [31.8, 29.5], [31.8, 48], [3, 48], [4, 39], [8, 33], [15, 29.5]])
  poly(C.teeShade, [[28.6, 31], [31.8, 29.8], [31.8, 48], [27, 48], [28, 38]]) // lado en sombra, el que da hacia ella
  retint(C.tee, C.teeRib, (u, v) => vy(v) >= 30.5 && u % 5 === 0) // canalé del punto
  poly(C.teeShade, [[24.2, 28.4], [27, 31.6], [29.9, 28.2], [29.9, 27.6], [27, 30.6], [24.2, 27.6]]) // borde del cuello

  // --- Ella: hombros al aire y top blanco de flores ---
  poly(C.skinE, [[35, 27.5], [41, 27.5], [49, 29.6], [57, 33.6], [60, 40.5], [60, 48], [31.4, 48], [31.4, 29.5], [33.2, 28]])
  poly(C.skinEs, [[31.6, 25.6], [35.4, 25.6], [35.4, 29], [31.6, 29]]) // bajo la barbilla, hasta la boca: cierra el hueco de luna
  poly(C.top, [[32.5, 34.4], [41, 33.4], [47, 33.2], [53, 34], [57, 36], [60, 40], [60, 48], [32.5, 48]])
  poly(C.top, [[41.2, 28.4], [42.9, 28.8], [43.4, 34], [41.6, 33.8]]) // tirante
  // Florecitas azules repartidas sin orden (dos celdas, para que se vean)
  retint(C.top, C.flower, (u, v) => ((Math.imul(u, 374761393) ^ Math.imul(v, 668265263)) >>> 0) % 19 === 0)
  for (let v = 0; v < H; v++) for (let u = 0; u < W - 1; u++) if (grid[v][u] === C.flower && grid[v][u + 1] === C.top && (u + v) % 2 === 0) grid[v][u + 1] = C.flower

  // --- Los cuellos ---
  poly(C.skinH, [[25.4, 24.6], [29.4, 26.2], [29.9, 29.6], [27, 31.6], [24.7, 29.2]])
  poly(C.skinHd, [[25.4, 25.2], [29.5, 26.6], [29.6, 28.4], [25.1, 27.6]]) // sombra bajo la mandíbula
  poly(C.skinE, [[35, 25.6], [40.4, 24.8], [41, 29], [40.2, 31], [35, 31], [35, 28.5]])
  poly(C.skinEs, [[34.2, 26], [39.2, 25], [39.6, 27.4], [34.4, 28.2]])

  // --- Colgante dorado de ella (cadena fina en V) ---
  line(C.gold, 36.1, 28.6, 38, 32.4, 0.6)
  line(C.gold, 40, 28.6, 38, 32.4, 0.6)
  ell(C.gold, 38, 33.2, 0.8, 1)
  ell(C.goldHi, 37.75, 32.9, 0.3, 0.35)

  // --- Ella: pelo largo suelto, cae por detrás del cuello y sobre el hombro ---
  poly(C.hairE, [[40.2, 22], [44.8, 19.5], [46.6, 25], [47.4, 32], [48.8, 39], [48.2, 41], [42.2, 41], [41.8, 35], [41, 29.5], [40.6, 26]])
  line(C.hairEl, 44.4, 24, 45.4, 33, 0.5)
  line(C.hairEl, 43, 27, 43.8, 38, 0.4)
  line(C.hairEl, 46.2, 30, 46.9, 38, 0.4)

  // =====================================================================================================================
  // LAS CARAS (dibujadas con él a la izquierda; el cuadro se espeja al final). Cada contorno de cara se define fila a fila (`front[v]` = última celda de piel de él / primera de ella)
  // en una rejilla antigua de 1,5 celdas por unidad (S0): así el perfil se mantiene limpio al cambiar el zoom del dibujo. Las dos caras se tocan frente con frente y barbilla con barbilla.
  // =====================================================================================================================
  const himFront = { 21: 48, 22: 48, 23: 48, 24: 48, 25: 48, 26: 48, 27: 47, 28: 47, 29: 48, 30: 48, 31: 48, 32: 47, 33: 47, 34: 47, 35: 47, 36: 47, 37: 47, 38: 47, 39: 46, 40: 45 }
  const herFront = { 21: 49, 22: 49, 23: 49, 24: 49, 25: 49, 26: 49, 27: 48, 28: 48, 29: 49, 30: 49, 31: 49, 32: 48, 33: 48, 34: 48, 35: 48, 36: 48, 37: 48, 38: 48, 39: 49, 40: 50 }
  const rows = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const himStairs = rows(21, 40).flatMap((v) => [[(himFront[v] + 1) / S0, v / S0], [(himFront[v] + 1) / S0, (v + 1) / S0]])
  const herStairs = rows(21, 40).flatMap((v) => [[herFront[v] / S0, v / S0], [herFront[v] / S0, (v + 1) / S0]])

  // --- ÉL (a la izquierda, mira a la derecha) ---
  poly(C.skinH, [[23.2, 24], [21.6, 20.5], [21.4, 17], [22.2, 14.4], [24, 12.6], [27, 11.6], [30, 11.8], [31.3, 13.2], ...himStairs, [28, 27.4], [25.6, 25.9]])
  poly(C.skinHs, [[26.4, 17.6], [28.6, 18.6], [30.2, 20.4], [28.2, 20.8], [26.4, 19.8]]) // sombra del pómulo
  // Pelo corto castaño oscuro, con copete hacia delante
  poly(C.hairH, [
    [22.2, 21.4], [20.8, 17.6], [21.2, 13.6], [23.2, 10.8], [26.2, 9.4], [29.6, 9.4], [32.2, 10.6], [33.2, 12.4], [32.9, 14.6],
    [31.8, 15.6], [29, 16], [27.6, 16.6], [26.5, 17.1], [26, 18], [24.6, 17.8], [24, 19], [24.2, 20.6], [23.6, 21.8],
  ])
  // Degradado: a los lados y en la nuca el pelo se acorta y deja ver la piel, en un tono más claro
  poly(C.hairFade, [[21, 17.6], [22.4, 21.6], [23.8, 21.9], [24.2, 20.4], [24, 19], [24.8, 17.9], [24.4, 16.4], [21.2, 15.6]])
  poly(C.hairFade, [[24.4, 16.4], [27, 16], [26.4, 18], [24.8, 17.9]]) // degradado de la sien, sobre la oreja
  poly(C.hairHl, [[25.2, 10.7], [29.8, 10.3], [31.4, 11.2], [30.4, 11.9], [26, 11.9]]) // brillo del flequillo
  poly(C.hairHl, [[28.6, 13.2], [31.6, 12.8], [31.8, 13.5], [28.8, 14]])
  line(C.hairHl, 23.4, 14.4, 27, 12.2, 0.5)
  ell(C.skinHs, 25.2, 19.8, 0.95, 1.6) // oreja
  ell(C.skinHd, 25.3, 19.9, 0.4, 0.95)
  // Barba corta de la foto: abraza la mandíbula desde la patilla hasta la barbilla, con bigote; solo sobre piel, con el borde difuminado.
  const isSkinH = (u, v) => [C.skinH, C.skinHs, C.skinHd].includes(grid[v]?.[u])
  const growBeard = (pts) => fillWhere(C.beardD, boxOf(pts), (x, y) => inPoly(x, y, pts) && isSkinH(Math.floor((x - X0) * S), Math.floor((y - Y0) * S)))
  growBeard([[26, 19.3], [26.7, 19.3], [27.3, 20], [28, 20.7], [28.7, 21.3], [29.3, 22], [30, 22.7], [30.7, 23.3], [31.3, 24], [32, 24.7], [32, 25.3], [31.3, 26], [30.7, 27.3], [28, 27.3], [27.3, 26.7], [27.3, 24.7], [26.7, 24], [26, 23.3]])
  growBeard([[28.7, 21.1], [32, 21.1], [32, 22.2], [29.3, 22.4]]) // bigote, bajo la nariz
  // Borde difuminado en dos escalones: un damero claro junto a la barba y otro más suelto un poco más allá
  const edge = (next, mod) => {
    const todo = []
    for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
      if (!isSkinH(u, v) || (u + v) % mod !== 0) continue
      if ([[0, 1], [0, -1], [1, 0], [-1, 0]].some(([du, dv]) => grid[v + dv]?.[u + du] === next)) todo.push([u, v])
    }
    for (const [u, v] of todo) grid[v][u] = C.beardL
  }
  edge(C.beardD, 2)
  edge(C.beardL, 4)
  // Ceja gruesa, ojo cerrado con pestañas y la sombra bajo él
  pbox(C.hairH, 29, 15.8, 32.6, 16.8)
  pbox(C.hairH, 30.4, 15, 32.6, 15.8)
  pbox(C.eye, 29.7, 17.5, 32, 18.2)
  pbox(C.eye, 29.3, 18.1, 29.9, 18.6)
  pbox(C.skinHs, 30.2, 18.4, 32, 19)

  // --- ELLA (a la derecha, mira a la izquierda; levanta la cara) ---
  poly(C.skinE, [...herStairs, [36.3, 26.8], [38.2, 24.6], [40.8, 21], [42, 17], [41.2, 13], [38.5, 11], [35.5, 10.8], [33.6, 12]])
  poly(C.skinEs, [[36.6, 17.6], [35.4, 18.6], [34, 20.4], [36, 20.8], [37.6, 19.8]]) // sombra del pómulo
  poly(C.skinEs, [[33.4, 26.3], [36.3, 25.8], [38.2, 23.6], [38.5, 25.2], [36.5, 27.3], [33.5, 27.7]]) // sombra de la mandíbula: separa la cara del cuello
  // Pelo negro recogido hacia atrás, con la raya en medio
  poly(C.hairE, [
    [32.6, 13.9], [33.8, 12], [35.6, 10.6], [38.6, 10.2], [41.6, 11.2], [43.8, 13.6], [44.8, 17.5], [44.6, 23], [42.4, 24.5], [40.4, 24],
    [40, 22.2], [39.9, 18.4], [38, 18], [37.2, 16.2], [35.8, 14.6], [34.4, 13.8],
  ])
  poly(C.hairEl, [[34, 12.6], [36, 11.4], [39, 11], [41, 11.6], [38.4, 12.2], [36, 13.2]]) // brillo de la raya
  line(C.hairEl, 34, 13.6, 36.8, 11.2, 0.45)
  ell(C.skinEs, 38.9, 20.2, 0.95, 1.5) // oreja y aro dorado
  ell(C.gold, 38.7, 23.4, 0.95, 1.2)
  ell(C.hairE, 38.7, 23.4, 0.45, 0.7)
  // Ojo cerrado con pestañas, mejilla sonrojada
  pbox(C.eye, 34.2, 16.5, 36.8, 17.2)
  pbox(C.eye, 36.4, 17.1, 37, 17.7)
  pbox(C.blush, 34.3, 20.2, 36.6, 21.6)
  // Ceja fina y párpado marcado, sin gafas
  pbox(C.hairE, 33.4, 14.7, 37.6, 15.4)
  pbox(C.hairE, 36.9, 15.2, 38, 15.9)
  pbox(C.skinEs, 34, 17.4, 37, 17.9)
  // Labios del beso, celda a celda (la raya entre las dos caras es la columna 45): ella, con arco de cupido, labio de arriba más oscuro, labio
  // de abajo más claro con un brillo y la sombra bajo él; él, bajo el bigote. Se juntan en una línea oscura (fila 37), la de la boca del beso.
  const cells = (color, v, u0, u1) => { for (let u = u0; u <= u1; u++) grid[v][u] = color }
  cells(C.lipsEd, 35, 47, 49)
  cells(C.lipsEd, 36, 46, 50)
  cells(C.lipsEd, 37, 48, 50)
  cells(C.lipsE, 38, 46, 50)
  cells(C.lipsHi, 38, 47, 48)
  cells(C.lipsE, 39, 46, 49)
  cells(C.lipsEd, 40, 47, 48)
  cells(C.skinEs, 41, 46, 49) // sombra bajo el labio
  cells(C.lipsHd, 36, 42, 44)
  cells(C.mouth, 37, 42, 47)
  cells(C.lipsH, 38, 41, 44)
  cells(C.lipsH, 39, 42, 44)

  // Todo se ha dibujado con él a la izquierda; como en la foto, ella va a la izquierda y él a la derecha: se vuelca en espejo
  for (const row of grid) row.reverse()
}

function emitPicture(pixelMesh, zCanvas, x0, yTop, cell) {
  const done = grid.map((row) => row.map(() => false))
  let rects = 0
  for (let v = 0; v < H; v++) {
    for (let u = 0; u < W; u++) {
      const c = grid[v][u]
      if (!c) throw new Error(`celda sin pintar en (${u}, ${v})`)
      if (done[v][u]) continue
      let u1 = u
      while (u1 + 1 < W && grid[v][u1 + 1] === c && !done[v][u1 + 1]) u1++
      let v1 = v
      grow: while (v1 + 1 < H) {
        for (let x = u; x <= u1; x++) if (grid[v1 + 1][x] !== c || done[v1 + 1][x]) break grow
        v1++
      }
      for (let y = v; y <= v1; y++) for (let x = u; x <= u1; x++) done[y][x] = true
      const xa = x0 + u * cell
      const xb = x0 + (u1 + 1) * cell
      const ya = yTop - (v1 + 1) * cell
      const yb = yTop - v * cell
      pixelMesh(c).quad([xa, ya, zCanvas], [xb, ya, zCanvas], [xb, yb, zCanvas], [xa, yb, zCanvas])
      rects++
    }
  }
  return rects
}

/** Vuelca el cuadro (o un trozo, `crop` en unidades de dibujo) como PNG ampliado: solo para verlo mientras se retoca. */
function writePng(file, { scale = 8, crop = [0, 0, W, H] } = {}) {
  const [u0, v0] = crop // la caja va en celdas
  const u1 = Math.min(W, crop[2])
  const v1 = Math.min(H, crop[3])
  const w = (u1 - u0) * scale
  const h = (v1 - v0) * scale
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1)
    raw[row] = 0
    for (let x = 0; x < w; x++) {
      const n = parseInt(grid[v0 + Math.floor(y / scale)][u0 + Math.floor(x / scale)].slice(1), 16)
      raw[row + 1 + x * 3] = (n >> 16) & 255
      raw[row + 2 + x * 3] = (n >> 8) & 255
      raw[row + 3 + x * 3] = n & 255
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
}

paintPicture()
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined }
if (arg('--png')) {
  const crop = arg('--crop')?.split(',').map(Number)
  writePng(arg('--png'), { scale: Number(arg('--zoom') ?? (crop ? 24 : 8)), crop })
  console.log(`cuadro ampliado → ${arg('--png')}`)
}

// =====================================================================================================================
// El objeto: lienzo, marco, caballete y peana (metros)
// =====================================================================================================================
const CANVAS_W = 4.8 // el lienzo mide 4,8 × 3,6 m
const CANVAS_H = 3.6
const CELL = CANVAS_W / W // lado de un píxel del cuadro: 5 cm
const CANVAS_Y0 = 1.55 // altura del borde inferior del lienzo
const CANVAS_Y1 = CANVAS_Y0 + CANVAS_H
const HALF_W = CANVAS_W / 2

/** Un material = una malla. Cada una dibuja en metros y se exporta con SCALE_FACTOR. */
const parts = {}
const part = (name, hex, rough = 0.8, glow = 0) => {
  const rgb = lin(hex)
  parts[name] = { mesh: new Mesh(SCALE_FACTOR), material: mat(name, rgb, rough, glow ? mul(rgb, glow) : undefined) }
  return parts[name].mesh
}
// El lienzo brilla un poco por sí mismo (luz de museo): de noche el cuadro tiene que leerse
const GLOW = 0.55
const pixelParts = new Map()
const pixelMesh = (hex) => {
  if (!pixelParts.has(hex)) {
    const rgb = lin(hex)
    pixelParts.set(hex, { mesh: new Mesh(SCALE_FACTOR), material: mat(`pintura ${hex}`, rgb, 0.9, mul(rgb, GLOW)) })
  }
  return pixelParts.get(hex).mesh
}

const goldOuter = part('marco-exterior', '#d4a62f', 0.45, 0.12)
const goldMid = part('marco-hondo', '#9b6f1f', 0.55, 0.06)
const goldLip = part('marco-labio', '#f2d27a', 0.4, 0.15)
const goldOrn = part('marco-adorno', '#f6dc8e', 0.4, 0.15)
const backing = part('trasera', '#5a3d28', 0.9)
const wood = part('caballete', '#8a5a34', 0.8)
const woodDark = part('caballete-oscuro', '#6a4326', 0.85)
const brass = part('laton', '#d7b04f', 0.35, 0.1)
const darkInk = part('rotulo', '#3b2a14', 0.8)
const lampGlow = part('luz', '#fff1c4', 0.3, 0.95)
const stone = part('peana', '#8d8a83', 0.95)
const stoneDark = part('peana-base', '#6f6d68', 0.95)

/** Marco rectangular hueco de grosor `t`: cuatro cajas. */
function ring(mesh, x0, x1, y0, y1, t, z0, z1) {
  mesh.box(x0, x0 + t, y0, y1, z0, z1)
  mesh.box(x1 - t, x1, y0, y1, z0, z1)
  mesh.box(x0 + t, x1 - t, y1 - t, y1, z0, z1)
  mesh.box(x0 + t, x1 - t, y0, y0 + t, z0, z1)
}

// --- Peana de piedra en dos escalones ---
stoneDark.box(-3.65, 3.65, 0, 0.05, -3.15, 1.25)
stone.box(-3.5, 3.5, 0.05, 0.16, -3.0, 1.1)

// --- Lienzo y trasera ---
const rects = emitPicture(pixelMesh, 0, -HALF_W, CANVAS_Y1, CELL)
backing.box(-HALF_W - 0.45, HALF_W + 0.45, CANVAS_Y0 - 0.45, CANVAS_Y1 + 0.45, -0.16, -0.1)

// --- Marco dorado: tres molduras de fuera adentro, más adornos en las esquinas, los lados y la cresta ---
const FX = HALF_W + 0.45 // 2,85
const FY0 = CANVAS_Y0 - 0.45
const FY1 = CANVAS_Y1 + 0.45
ring(goldOuter, -FX, FX, FY0, FY1, 0.2, -0.12, 0.2)
ring(goldMid, -FX + 0.2, FX - 0.2, FY0 + 0.2, FY1 - 0.2, 0.13, -0.12, 0.14)
ring(goldLip, -FX + 0.33, FX - 0.33, FY0 + 0.33, FY1 - 0.33, 0.12, -0.12, 0.17)
for (const sx of [-1, 1]) {
  for (const y of [FY0, FY1]) {
    goldOrn.box(sx * FX - 0.28, sx * FX + 0.28, y - 0.28, y + 0.28, -0.12, 0.26)
    goldMid.box(sx * FX - 0.14, sx * FX + 0.14, y - 0.14, y + 0.14, 0.26, 0.31)
  }
  goldOrn.box(sx * FX - 0.2, sx * FX + 0.2, (FY0 + FY1) / 2 - 0.2, (FY0 + FY1) / 2 + 0.2, -0.12, 0.24)
}
goldOrn.box(-0.75, 0.75, FY1, FY1 + 0.2, -0.12, 0.22) // cresta en dos escalones
goldOuter.box(-0.45, 0.45, FY1 + 0.2, FY1 + 0.38, -0.1, 0.2)

// --- Placa de latón en el listón de abajo, con tres renglones ---
brass.box(-0.85, 0.85, FY0 + 0.08, FY0 + 0.36, 0.14, 0.235)
for (const [y, half] of [[FY0 + 0.26, 0.6], [FY0 + 0.2, 0.45], [FY0 + 0.14, 0.52]]) darkInk.box(-half, half, y, y + 0.03, 0.235, 0.245)

// --- Luz de cuadro de museo: poste, brazo y barra con una tira que alumbra ---
brass.box(-0.04, 0.04, FY1 + 0.38, FY1 + 0.7, 0.08, 0.16)
brass.box(-0.04, 0.04, FY1 + 0.66, FY1 + 0.74, 0.08, 0.95)
brass.box(-0.95, 0.95, FY1 + 0.52, FY1 + 0.7, 0.85, 1.05)
lampGlow.box(-0.85, 0.85, FY1 + 0.48, FY1 + 0.52, 0.87, 1.03)

// --- Caballete: balda, dos patas delanteras con travesaños y una pata trasera inclinada ---
wood.box(-2.75, 2.75, FY0 - 0.18, FY0, -0.45, 0.5) // balda donde se apoya el marco
for (const sx of [-1, 1]) wood.box(sx * 2.35 - 0.11, sx * 2.35 + 0.11, 0.1, FY1 + 0.18, -0.46, -0.24)
woodDark.box(-2.3, 2.3, 0.42, 0.58, -0.46, -0.24)
woodDark.box(-2.3, 2.3, 2.9, 3.06, -0.46, -0.24)
wood.box(-2.46, 2.46, FY1 + 0.02, FY1 + 0.18, -0.46, -0.24)
woodDark.extrude(-0.11, 0.11, [[0.1, -2.72], [0.1, -2.46], [FY1 + 0.02, -0.24], [FY1 + 0.02, -0.46]])

// =====================================================================================================================
const meshes = [...Object.values(parts), ...pixelParts.values()]
const glb = buildGlb('cuadro-el-beso', meshes.map((p) => p.mesh), meshes.map((p) => p.material), 'doce-recuerdos build-painting-glb')
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, glb)
const triangles = meshes.reduce((sum, p) => sum + p.mesh.indices.length / 3, 0)
console.log(`painting.glb ${glb.length} bytes, ${triangles} triángulos (${rects} rectángulos de pintura, ${pixelParts.size} colores) → ${OUT}`)
