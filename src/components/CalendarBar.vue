<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { useNavigationStore } from '@/stores/navigation'
import { usePlacesStore } from '@/stores/places'

const calendar = useCalendarStore()
const navigation = useNavigationStore()
const places = usePlacesStore()

const strip = ref<HTMLElement | null>(null)

// Con el ratón la barra también se desplaza, como con el dedo en el móvil: la rueda la mueve en horizontal
// y se puede arrastrar. El táctil usa el desplazamiento nativo y no pasa por aquí.
const DRAG_THRESHOLD_PX = 4
const WHEEL_LINE_PX = 16
let drag: { pointerId: number; startX: number; startScroll: number; moved: boolean } | null = null
// Tras arrastrar llega un clic que no debe abrir el recuerdo sobre el que se soltó el ratón
let suppressClick = false
const dragging = ref(false)

function onWheel(event: WheelEvent): void {
  const el = strip.value
  // Un trackpad ya manda desplazamiento horizontal y se deja en paz; la rueda del ratón solo manda el vertical
  if (!el || el.scrollWidth <= el.clientWidth || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
  event.preventDefault()
  el.scrollBy({ left: event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * WHEEL_LINE_PX : event.deltaY })
}

// El movimiento y el soltado se escuchan en `window`, no en la lista: así el arrastre sigue y termina bien
// aunque el ratón salga de la barra (setPointerCapture no es de fiar, Chrome lo suelta al instante).
function onPointerDown(event: PointerEvent): void {
  suppressClick = false
  if (event.pointerType !== 'mouse' || event.button !== 0 || !strip.value) return
  drag = { pointerId: event.pointerId, startX: event.clientX, startScroll: strip.value.scrollLeft, moved: false }
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)
}

function onPointerMove(event: PointerEvent): void {
  const el = strip.value
  if (!drag || !el || event.pointerId !== drag.pointerId) return
  const dx = event.clientX - drag.startX
  if (!drag.moved) {
    if (Math.abs(dx) < DRAG_THRESHOLD_PX) return
    drag.moved = true
    dragging.value = true
  }
  el.scrollLeft = drag.startScroll - dx
}

function endDrag(): void {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', endDrag)
  window.removeEventListener('pointercancel', endDrag)
  if (drag?.moved) suppressClick = true
  drag = null
  dragging.value = false
}

function onClickCapture(event: MouseEvent): void {
  if (!suppressClick) return
  suppressClick = false
  event.stopPropagation()
  event.preventDefault()
}

onUnmounted(endDrag)

/** El recuerdo de hoy: el último cuya fecha ya ha llegado (antes del primer día no hay ninguno). Sale por fecha también en el preview. */
const currentId = computed(() => {
  const arrived = places.months.filter((m) => m.date <= calendar.today)
  return arrived.length ? Math.max(...arrived.map((m) => m.id)) : null
})

/** Desplaza la barra para dejar el recuerdo `id` en el centro; en los extremos (los primeros y los últimos días) se queda lo más cerca que permite el desplazamiento. */
function centerOn(id: number | null, behavior: ScrollBehavior): void {
  const el = strip.value
  const button = id === null ? null : el?.querySelector<HTMLElement>(`[data-month="${id}"]`)
  if (!el || !button) return
  const bar = el.getBoundingClientRect()
  const circle = button.getBoundingClientRect()
  el.scrollBy({ left: circle.left + circle.width / 2 - (bar.left + bar.width / 2), behavior })
}

// Al aparecer la barra (al abrir la web y cada vez que vuelve tras una hoja o un viaje) queda centrado el día de hoy, o el recuerdo abierto si lo hay
onMounted(() => centerOn(calendar.activeId ?? currentId.value, 'auto'))
// Y si la pestaña sigue abierta al cambiar de día, la barra pasa sola al nuevo día
watch(currentId, (id) => centerOn(id, 'smooth'))

// La barra se desplaza sola para que el recuerdo abierto quede a la vista
watch(
  () => calendar.activeId,
  async (id) => {
    if (id === null) return
    await nextTick()
    strip.value
      ?.querySelector<HTMLElement>(`[data-month="${id}"]`)
      ?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  },
)
</script>

<template>
  <nav class="bar" aria-label="Calendario de recuerdos" data-testid="calendar-bar">
    <button type="button" class="overview" aria-label="Vista general" data-testid="overview" @click="navigation.goToOverview()">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
      </svg>
    </button>
    <ol
      ref="strip"
      class="recuerdos"
      :class="{ dragging }"
      @wheel="onWheel"
      @pointerdown="onPointerDown"
      @click.capture="onClickCapture"
    >
      <li v-for="month in places.months" :key="month.id">
        <button
          type="button"
          class="recuerdo"
          :class="{ unlocked: calendar.isUnlocked(month.id), active: calendar.activeId === month.id }"
          :data-month="month.id"
          :aria-label="`Recuerdo ${month.id}${calendar.isUnlocked(month.id) ? '' : ' (bloqueado)'}`"
          @click="navigation.goToMonth(month.id)"
        >
          {{ month.id }}
        </button>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.bar {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  width: min(26rem, 100%);
  padding: 0.4rem 0.5rem;
  border-radius: 999px;
  background: rgb(11 16 32 / 0.94); /* sin backdrop-filter: desenfocar un mapa WebGL que se redibuja es caro en móviles flojos */
  box-shadow: 0 6px 28px rgb(0 0 0 / 0.45);
}

button {
  flex: none;
  border: 0;
  color: inherit;
  font: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.overview {
  display: grid;
  place-items: center;
  width: 2.6rem;
  height: 2.6rem;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.1);
}

/* Los recuerdos se desplazan en horizontal; los bordes se difuminan para que se note que hay más */
.recuerdos {
  display: flex;
  flex: 1;
  gap: 0.4rem;
  margin: 0;
  /* El margen vertical evita que el overflow recorte el aro del recuerdo activo */
  padding: 0.25rem 0.5rem;
  list-style: none;
  overflow-x: auto;
  scrollbar-width: none;
  mask-image: linear-gradient(to right, transparent, #000 0.6rem, #000 calc(100% - 0.6rem), transparent);
}

.recuerdos::-webkit-scrollbar {
  display: none;
}

/* Solo con ratón: la mano indica que se puede arrastrar */
@media (hover: hover) and (pointer: fine) {
  .recuerdos {
    cursor: grab;
  }

  .recuerdos.dragging,
  .recuerdos.dragging .recuerdo {
    cursor: grabbing;
    user-select: none;
  }
}

.recuerdo {
  display: grid;
  place-items: center;
  width: 2.6rem;
  height: 2.6rem;
  border: 1px solid rgb(244 241 234 / 0.35);
  border-radius: 50%;
  background: transparent;
  color: rgb(244 241 234 / 0.6);
  font-weight: 700;
  transition: background 0.2s ease;
}

.recuerdo.unlocked {
  border-color: #ffd36b;
  background: #ffd36b;
  color: #1a1405;
}

.recuerdo.active {
  outline: 2px solid #fff;
  outline-offset: 2px;
}
</style>
