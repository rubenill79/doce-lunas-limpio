<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { SHEET_PEEK_RATIO } from '@/config'
import { Fireworks } from '@/effects/fireworks'
import { mapRef } from '@/map/mapInstance'
import { useCalendarStore } from '@/stores/calendar'
import { usePlacesStore } from '@/stores/places'
import { useTourStore } from '@/stores/tour'

// Fuegos artificiales al llegar la cámara a un recuerdo. El recuerdo activo (`calendar.activeId`) se fija justo al
// terminar el vuelo, así que basta con vigilarlo. Estallan alrededor del sitio donde ha quedado el modelo, en la parte
// del mapa que deja libre la hoja. Quien prefiere menos movimiento no los ve.

/** Un instante después de llegar, para que la hoja ya esté subiendo cuando salga el primer cohete */
const START_DELAY_MS = 250

const calendar = useCalendarStore()
const places = usePlacesStore()
const tour = useTourStore()
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

const canvas = ref<HTMLCanvasElement | null>(null)
let show: Fireworks | null = null
let timer = 0

function celebrate(id: number): void {
  const el = canvas.value
  if (!show || !el) return
  const width = el.clientWidth
  // La hoja tapa el tramo de abajo: el espectáculo ocurre en lo que queda libre
  const visible = el.clientHeight * (1 - SHEET_PEEK_RATIO)
  const month = places.months.find((m) => m.id === id)
  const map = mapRef.value
  // La cámara ya ha centrado el recuerdo en esa zona libre; se proyecta por si ha quedado algo desplazado
  const point = month && map ? map.project(month.coords) : null
  show.celebrate({
    cx: clampTo(point?.x ?? width / 2, width * 0.2, width * 0.8),
    // El punto del mapa es el del suelo y el modelo sube desde él: el centro de los fuegos queda algo más arriba
    cy: clampTo((point?.y ?? visible / 2) - 40, visible * 0.2, visible * 0.8),
    width,
    height: visible,
  })
}

const clampTo = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

watch(
  () => calendar.activeId,
  (id) => {
    window.clearTimeout(timer)
    show?.cancel() // otro recuerdo o cerrar la hoja corta el espectáculo
    if (id === null || !calendar.isUnlocked(id) || reducedMotion.matches) return
    timer = window.setTimeout(() => celebrate(id), START_DELAY_MS)
  },
)

// Al acabar el recorrido de un recuerdo (p. ej. el de Sevilla), con la cámara de vuelta en su modelo, otra ronda de fuegos para cerrarlo
watch(
  () => tour.ended,
  () => {
    const id = calendar.activeId
    if (id === null || !calendar.isUnlocked(id) || reducedMotion.matches) return
    window.clearTimeout(timer)
    show?.cancel()
    celebrate(id)
  },
)

onMounted(() => {
  if (canvas.value) show = new Fireworks(canvas.value)
})
onUnmounted(() => {
  window.clearTimeout(timer)
  show?.dispose()
  show = null
})
</script>

<template>
  <canvas ref="canvas" class="fireworks" aria-hidden="true" data-testid="fireworks" />
</template>

<style scoped>
/* Por encima del mapa y de la barra, por debajo de la hoja (z-index 3): los cohetes salen de detrás de ella. No recibe toques. */
.fireworks {
  position: absolute;
  inset: 0;
  z-index: 2;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
