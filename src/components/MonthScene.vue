<script setup lang="ts">
import { ref } from 'vue'
import { TresCanvas } from '@tresjs/core'
import MonthSceneContent from '@/components/MonthSceneContent.vue'

// Escena 3D del panel de un mes (TresJS): solo vive aquí, dentro de la hoja; nunca encima del mapa.
// Se monta al abrir el recuerdo y se desmonta al cerrarlo, así no hay un segundo contexto WebGL
// abierto mientras se navega por el mapa. El alto lo fija la hoja (`--scene-h`, que crece al ampliarla) y, en
// pantallas anchas, la escena ocupa la columna izquierda entera. La cámara está en MonthSceneContent.

defineProps<{
  /** Ruta del .glb del mes, relativa a `public/` */
  modelUrl: string
}>()

/** Giro que añade el usuario al arrastrar (rad por píxel) */
const DRAG_SENSITIVITY = 0.012

const ready = ref(false)
const yaw = ref(0)
const dragging = ref(false)
let lastX = 0

function onPointerDown(event: PointerEvent): void {
  dragging.value = true
  lastX = event.clientX
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging.value) return
  yaw.value += (event.clientX - lastX) * DRAG_SENSITIVITY
  lastX = event.clientX
}

function onPointerUp(): void {
  dragging.value = false
}
</script>

<template>
  <div
    class="scene"
    :class="{ ready }"
    data-testid="month-scene"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
  >
    <!-- dpr limitado a 2: en pantallas de 3x, dibujar a 3x no se nota aquí y cuesta mucho -->
    <TresCanvas alpha :clear-alpha="0" :dpr="[1, 2]" :fps-limit="60">
      <MonthSceneContent :model-url="modelUrl" :yaw="yaw" :paused="dragging" @loaded="ready = true" />
    </TresCanvas>
  </div>
</template>

<style scoped>
.scene {
  position: relative;
  flex: none;
  height: var(--scene-h, 240px);
  /* Los arrastres horizontales giran el modelo; los verticales se dejan al navegador (no bloquean la hoja) */
  touch-action: pan-y;
  cursor: grab;
  opacity: 0;
  transition:
    opacity 0.6s ease,
    height 0.45s cubic-bezier(0.2, 0.8, 0.2, 1);
  /* Resplandor cálido tras el modelo */
  /* closest-side: el resplandor llega a cero antes de tocar los bordes del lienzo (si no, se ve un rectángulo) */
  background: radial-gradient(closest-side at 50% 55%, rgb(255 211 107 / 0.16), transparent);
}

.scene.ready {
  opacity: 1;
}

.scene :deep(canvas) {
  display: block;
}

/* Pantalla ancha: el modelo ocupa toda la columna izquierda de la hoja (el texto va a la derecha) */
@media (min-width: 880px) {
  .scene {
    grid-column: 1;
    grid-row: 1 / span 2;
    height: auto;
    min-height: 0;
  }
}
</style>
