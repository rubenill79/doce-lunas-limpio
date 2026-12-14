import { Box3, CanvasTexture, Group, Mesh, PerspectiveCamera, SRGBColorSpace, Texture, Vector3 } from 'three'
import type { Material, Object3D } from 'three'

// Utilidades de la escena 3D del panel de cada mes (TresJS). Las de aquí no dependen de Vue.

/** Medidas del modelo ya centrado y escalado: su alto y el radio del círculo que barre al girar sobre su eje. */
export interface FittedSize {
  height: number
  radius: number
}

/**
 * Centra el modelo en el origen y lo escala para que su lado mayor mida `size`. Los .glb de cada
 * mes vendrán con tamaños y orígenes distintos; así todos se ven igual de grandes en el panel.
 * Devuelve el grupo contenedor y sus medidas (para colocar el anillo del suelo y encuadrar la cámara).
 */
export function fitModel(model: Object3D, size: number): { group: Group } & FittedSize {
  const box = new Box3().setFromObject(model)
  const extent = box.getSize(new Vector3())
  const center = box.getCenter(new Vector3())
  const factor = size / Math.max(extent.x, extent.y, extent.z, 1e-6)
  model.position.sub(center)
  const group = new Group()
  group.add(model)
  group.scale.setScalar(factor)
  // Al girar, la esquina más lejana de la caja barre un círculo: ese es el ancho máximo que ocupa
  return { group, height: extent.y * factor, radius: (Math.hypot(extent.x, extent.z) / 2) * factor }
}

/** Anillo de luz bajo el modelo: su radio y su altura (y) en la escena. */
export interface RingSize {
  radius: number
  y: number
}

/** Cámara que encuadra el modelo: a qué distancia del punto que mira y a qué altura está ese punto. */
export interface Framing {
  distance: number
  targetY: number
}

/**
 * Encuadre de la cámara (elevada `elevationDeg` sobre el horizonte) para que el modelo —en cualquier giro— y su anillo
 * llenen el lienzo sin salirse. Depende de la proporción del lienzo: en una columna estrecha manda el ancho, en una
 * franja baja manda el alto. Como el anillo cuelga por debajo del modelo, la cámara no mira al centro del modelo sino al
 * centro del conjunto (`targetY`), y así no se desperdicia sitio arriba. Búsqueda binaria sobre muestras del contorno.
 */
export function framingCamera(model: FittedSize, ring: RingSize, aspect: number, fovDeg: number, elevationDeg: number, fill = 0.95): Framing {
  const camera = new PerspectiveCamera(fovDeg, aspect, 0.1, 100)
  const elevation = (elevationDeg * Math.PI) / 180
  const halfFov = Math.tan((fovDeg * Math.PI) / 360)
  const bob = 0.06 // el modelo flota arriba y abajo
  const points: Vector3[] = []
  const circle = (r: number, y: number): void => {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      points.push(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r))
    }
  }
  circle(model.radius, model.height / 2 + bob)
  circle(model.radius, -model.height / 2 - bob)
  circle(ring.radius, ring.y)

  /** Pone la cámara a `distance` mirando a (0, targetY, 0) y devuelve el rango vertical y el ancho máximo (en coordenadas normalizadas) que ocupan los puntos. */
  const view = (distance: number, targetY: number): { top: number; bottom: number; side: number; visible: boolean } => {
    camera.position.set(0, targetY + Math.sin(elevation) * distance, Math.cos(elevation) * distance)
    camera.lookAt(0, targetY, 0)
    camera.updateMatrixWorld(true)
    let top = -Infinity
    let bottom = Infinity
    let side = 0
    let visible = true
    for (const p of points) {
      const q = p.clone().project(camera)
      if (q.z >= 1) visible = false
      top = Math.max(top, q.y)
      bottom = Math.min(bottom, q.y)
      side = Math.max(side, Math.abs(q.x))
    }
    return { top, bottom, side, visible }
  }

  /** El punto al que mirar para que el conjunto quede centrado en vertical a esa distancia */
  const centreAt = (distance: number): number => {
    let targetY = 0
    for (let i = 0; i < 3; i++) {
      const { top, bottom } = view(distance, targetY)
      targetY += ((top + bottom) / 2) * distance * halfFov
    }
    return targetY
  }

  // Por debajo de esto la cámara estaría dentro del anillo
  let near = Math.max(model.radius, ring.radius) + 0.5
  let far = 24
  for (let i = 0; i < 28; i++) {
    const mid = (near + far) / 2
    const { top, bottom, side, visible } = view(mid, centreAt(mid))
    if (visible && side <= fill && Math.max(top, -bottom) <= fill) far = mid
    else near = mid
  }
  return { distance: far, targetY: centreAt(far) }
}

/** Punto de luz suave (degradado radial blanco → transparente) para las partículas: sin esto salen cuadradas. */
export function createGlowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    gradient.addColorStop(0, 'rgba(255,255,255,1)')
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.45)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 64, 64)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

/** Libera la memoria de GPU de un objeto y de todo lo que cuelga de él (geometrías, materiales y texturas). */
export function disposeObject(root: Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    object.geometry.dispose()
    const materials: Material[] = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) {
      for (const value of Object.values(material as unknown as Record<string, unknown>)) {
        if (value instanceof Texture) value.dispose()
      }
      material.dispose()
    }
  })
}
