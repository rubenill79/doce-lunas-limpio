// Pequeña geometría 3D para los generadores de modelos: ejes locales, cajas y vigas orientadas, prismas de 8 lados. Se dibuja sobre un `Mesh`
// de scripts/lib/glb.mjs (que aplica la escala y el desplazamiento de salida); aquí los puntos van en las unidades de dibujo del script.

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (v) => mul(v, 1 / (Math.hypot(...v) || 1))
export const lerp = (a, b, t) => add(mul(a, 1 - t), mul(b, t))

/** Ejes locales con origen en `origin` (x a la derecha, y arriba, z hacia `forward`) y escala `s`. Devuelve la función que lleva un punto local al mundo. */
export function frame(origin, forward, s = 1) {
  const f = norm(forward)
  let r = cross(f, [0, 1, 0])
  if (Math.hypot(...r) < 1e-6) r = [1, 0, 0]
  r = norm(r)
  const u = cross(r, f)
  return (p) => add(origin, add(add(mul(r, p[0] * s), mul(u, p[1] * s)), mul(f, p[2] * s)))
}

/** Caja alineada con los ejes locales de `T` (ver `frame`). */
export function localBox(mesh, T, x0, x1, y0, y1, z0, z1) {
  const corners = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]].map(T)
  mesh.solid(corners, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
}

/** Viga de sección cuadrada de lado `w` entre dos puntos (una pata del trípode, un brazo). */
export function beam(mesh, a, b, w) {
  localBox(mesh, frame(a, sub(b, a)), -w / 2, w / 2, -w / 2, w / 2, 0, Math.hypot(...sub(b, a)))
}

/** Prisma de `sides` lados y radio `r` a lo largo del eje z local, entre z0 y z1 (el barril del objetivo). */
export function prism(mesh, T, r, z0, z1, sides = 8) {
  const points = []
  for (const z of [z0, z1]) for (let i = 0; i < sides; i++) points.push(T([r * Math.cos(((i + 0.5) * 2 * Math.PI) / sides), r * Math.sin(((i + 0.5) * 2 * Math.PI) / sides), z]))
  points.push(T([0, 0, z0]), T([0, 0, z1]))
  const faces = []
  for (let i = 0; i < sides; i++) faces.push([i, (i + 1) % sides, ((i + 1) % sides) + sides, i + sides])
  for (let i = 0; i < sides; i += 2) {
    faces.push([2 * sides, i, i + 1, (i + 2) % sides])
    faces.push([2 * sides + 1, sides + i, sides + i + 1, sides + ((i + 2) % sides)])
  }
  mesh.solid(points, faces)
}
