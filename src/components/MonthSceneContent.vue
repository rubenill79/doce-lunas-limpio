<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import { useLoop, useTres } from '@tresjs/core'
import { useGLTF } from '@tresjs/cientos'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  RingGeometry,
} from 'three'
import type { Group } from 'three'
import { createGlowTexture, disposeObject, fitModel, framingCamera } from '@/scene/sceneUtils'
import type { FittedSize } from '@/scene/sceneUtils'

// Contenido de la escena del panel: el modelo del mes grande y girando, luces cálidas con un
// contraluz azul (la noche del fondo) y partículas de luz que suben despacio. Va aparte de
// MonthScene porque `useLoop` solo funciona dentro del lienzo de TresJS.
// La cámara también vive aquí: su distancia se calcula con el tamaño del modelo y la proporción del lienzo,
// para que el modelo llene el espacio tanto en la franja ancha del móvil como en la columna alta de un monitor.

const props = defineProps<{
  /** Ruta del .glb relativa a `public/` */
  modelUrl: string
  /** Giro extra (rad) que el usuario añade arrastrando */
  yaw: number
  /** Pausa el giro automático mientras el usuario arrastra */
  paused: boolean
}>()
const emit = defineEmits<{ loaded: [] }>()

/** Lado mayor del modelo en unidades de la escena (la cámara se acerca o se aleja para que llene el lienzo). */
const MODEL_SIZE = 1.9
/** Velocidad del giro automático (rad/s): una vuelta cada ~20 s. */
const SPIN_SPEED = 0.32
const FOV = 38
/** Cámara algo por encima del modelo: se ve el anillo del suelo como una elipse. */
const CAMERA_ELEVATION_DEG = 10
/** Encuadre mientras no se conoce el modelo ni el lienzo */
const DEFAULT_DISTANCE = 4
const DEFAULT_ASPECT = 1.5

const PARTICLES = 56
const PARTICLE_BOTTOM = -1.4
const PARTICLE_TOP = 1.8
/** La nube de partículas está pensada para un anillo de este radio; con modelos más anchos o estrechos se escala. */
const PARTICLE_REF_RING_RADIUS = 1.4

// Quien prefiere menos movimiento ve la escena quieta (el modelo y las partículas no se animan)
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const { state } = useGLTF(`${import.meta.env.BASE_URL}${props.modelUrl}`)
const model = shallowRef<Group | null>(null)
const spinner = shallowRef<Group | null>(null)
const fitted = shallowRef<(FittedSize & { ringRadius: number; ringY: number }) | null>(null)

// Anillo de luz en el suelo, bajo el modelo: da sensación de escenario. Es de radio 1 y se escala al del modelo.
const ring = new Mesh(
  new RingGeometry(0.975, 1, 96),
  new MeshBasicMaterial({ color: '#ffd36b', transparent: true, opacity: 0.5, side: DoubleSide, blending: AdditiveBlending, depthWrite: false }),
)
ring.rotation.x = -Math.PI / 2

// Partículas: cada una sube a su ritmo, oscila un poco y vuelve abajo al llegar arriba
const positions = new Float32Array(PARTICLES * 3)
const seeds = Array.from({ length: PARTICLES }, () => ({
  angle: Math.random() * Math.PI * 2,
  radius: 0.9 + Math.random() * 1.5,
  speed: 0.08 + Math.random() * 0.16,
  phase: Math.random() * Math.PI * 2,
  y: PARTICLE_BOTTOM + Math.random() * (PARTICLE_TOP - PARTICLE_BOTTOM),
}))

function placeParticles(elapsed: number): void {
  seeds.forEach((s, i) => {
    positions[i * 3] = Math.cos(s.angle) * s.radius + Math.sin(elapsed * 0.6 + s.phase) * 0.06
    positions[i * 3 + 1] = s.y
    positions[i * 3 + 2] = Math.sin(s.angle) * s.radius
  })
}
placeParticles(0)

const particleGeometry = new BufferGeometry()
particleGeometry.setAttribute('position', new BufferAttribute(positions, 3))
const particleMaterial = new PointsMaterial({
  map: createGlowTexture(),
  color: '#ffd36b',
  size: 0.24,
  transparent: true,
  opacity: 0.9,
  depthWrite: false,
  blending: AdditiveBlending,
})
const particles = new Points(particleGeometry, particleMaterial)
// Las posiciones cambian cada fotograma: la esfera de recorte calculada al principio dejaría de valer
particles.frustumCulled = false

watch(
  state,
  (gltf) => {
    if (!gltf || model.value) return
    const { group, height, radius } = fitModel(gltf.scene, MODEL_SIZE)
    model.value = group
    const ringRadius = radius * 1.06 + 0.1
    const ringY = -height / 2 - 0.05
    ring.scale.setScalar(ringRadius)
    ring.position.y = ringY
    particles.scale.setScalar(ringRadius / PARTICLE_REF_RING_RADIUS)
    fitted.value = { height, radius, ringRadius, ringY }
    emit('loaded')
  },
  { immediate: true },
)

// Cámara: se recalcula solo cuando cambia el modelo o la proporción del lienzo (no en cada fotograma)
const { sizes, camera } = useTres()
const cameraShot = computed(() => {
  const f = fitted.value
  const aspect = sizes.aspectRatio.value
  const usable = Number.isFinite(aspect) && aspect > 0 ? aspect : DEFAULT_ASPECT
  const { distance, targetY } = f
    ? framingCamera({ height: f.height, radius: f.radius }, { radius: f.ringRadius, y: f.ringY }, usable, FOV, CAMERA_ELEVATION_DEG)
    : { distance: DEFAULT_DISTANCE, targetY: 0 }
  const elevation = (CAMERA_ELEVATION_DEG * Math.PI) / 180
  return { position: [0, targetY + Math.sin(elevation) * distance, Math.cos(elevation) * distance] as const, targetY }
})

let angle = 0
const { onBeforeRender } = useLoop()
onBeforeRender(({ delta, elapsed }) => {
  const view = camera.value
  if (view) {
    view.position.set(...cameraShot.value.position)
    view.lookAt(0, cameraShot.value.targetY, 0)
  }
  if (reducedMotion) return
  if (!props.paused) angle += delta * SPIN_SPEED
  if (spinner.value) {
    spinner.value.rotation.y = angle + props.yaw
    spinner.value.position.y = Math.sin(elapsed * 0.9) * 0.05 // flota suavemente
  }
  for (const s of seeds) {
    s.y += s.speed * delta
    if (s.y > PARTICLE_TOP) s.y = PARTICLE_BOTTOM
    s.angle += delta * 0.1
  }
  placeParticles(elapsed)
  particleGeometry.attributes.position!.needsUpdate = true
})

// Con reducedMotion el bucle no mueve nada, pero el arrastre del usuario debe seguir girando el modelo
watch(
  () => props.yaw,
  (yaw) => {
    if (reducedMotion && spinner.value) spinner.value.rotation.y = yaw
  },
)

// CLAUDE.md: liberar recursos al desmontar. El lienzo libera su renderer; esto es lo que creamos nosotros.
onBeforeUnmount(() => {
  if (model.value) disposeObject(model.value)
  disposeObject(ring)
  ring.geometry.dispose()
  ;(ring.material as MeshBasicMaterial).dispose()
  particleGeometry.dispose()
  particleMaterial.map?.dispose()
  particleMaterial.dispose()
})
</script>

<template>
  <TresPerspectiveCamera :fov="FOV" :near="0.1" :far="60" />
  <TresAmbientLight color="#ffe9c4" :intensity="0.9" />
  <TresDirectionalLight :position="[3, 4, 2.5]" color="#fff1d6" :intensity="2.4" />
  <!-- Contraluz azul: recorta el modelo contra el fondo de noche -->
  <TresDirectionalLight :position="[-3.5, 1.5, -3]" color="#7fa8ff" :intensity="1.5" />

  <TresGroup ref="spinner">
    <primitive v-if="model" :object="model" />
  </TresGroup>
  <primitive :object="ring" />
  <primitive :object="particles" />
</template>
