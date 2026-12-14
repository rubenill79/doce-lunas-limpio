<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { SHEET_PEEK_RATIO } from '@/config'
import type { MonthEntry } from '@/data/months'
import { formatDay } from '@/format'
import { useCalendarStore } from '@/stores/calendar'
import { useNavigationStore } from '@/stores/navigation'
import { useTourStore } from '@/stores/tour'

// Hoja inferior con el recuerdo del mes. Tiene tres posiciones: cerrada, a media altura (el mapa
// sigue visible encima, con el modelo del mes) y ampliada. Se arrastra desde la cabecera o se
// alterna con el botón de ampliar. Entre la cabecera y el texto va la escena TresJS del modelo (MonthScene).
// En pantallas anchas (≥ 880 px) se convierte en dos columnas: el modelo grande a la izquierda y el texto a la derecha.
// Las medidas que cambian con el ancho (alto de la hoja, hueco que asoma, alto del modelo) son variables CSS:
// la lógica de los gestos es la misma en ambos casos.

type SheetState = 'closed' | 'peek' | 'full'

/** Alto de la hoja ampliada, en % del alto de pantalla. A media altura asoma SHEET_PEEK_RATIO (el mismo hueco que reserva la cámara). */
const SHEET_HEIGHT_VH = 88
const sheetVars = { '--full-h': `${SHEET_HEIGHT_VH}dvh`, '--peek-h': `${SHEET_PEEK_RATIO * 100}dvh` }
/** Recorrido mínimo (px) para que un arrastre cuente como gesto y no como un toque. */
const DRAG_THRESHOLD = 70
const TAP_THRESHOLD = 6

// Three.js y TresJS pesan mucho y solo hacen falta al abrir un recuerdo: se cargan aparte para no
// retrasar el mapa, y se precargan con calma poco después de arrancar (no al abrir, que se notaría).
const loadScene = () => import('@/components/MonthScene.vue')
const MonthScene = defineAsyncComponent(loadScene)
const PRELOAD_DELAY_MS = 4000

const calendar = useCalendarStore()
const navigation = useNavigationStore()
const tour = useTourStore()

/** Mes que se muestra. Se conserva mientras la hoja baja para cerrarse, para que no se vacíe a mitad de animación. */
const shown = ref<MonthEntry | null>(null)
const state = ref<SheetState>('closed')
const dragging = ref(false)
const dragY = ref(0)

/**
 * La escena (un segundo contexto WebGL) solo existe con la hoja abierta. Al cerrar se espera a que
 * acabe la animación de bajada para desmontarla: así no desaparece de golpe mientras se desliza.
 */
const sceneMounted = ref(false)
let unmountTimer = 0

const paragraphs = computed(() => shown.value?.text.split(/\n{2,}/) ?? [])

watch(
  () => calendar.activeMonth,
  (month) => {
    if (month && calendar.isUnlocked(month.id)) {
      shown.value = month
      // Un fotograma después, para que la transición parta de la posición cerrada
      requestAnimationFrame(() => {
        if (calendar.activeId === month.id) state.value = 'peek'
      })
    } else {
      state.value = 'closed'
    }
  },
  { immediate: true },
)

watch(state, (current) => {
  window.clearTimeout(unmountTimer)
  if (current !== 'closed') sceneMounted.value = true
  else unmountTimer = window.setTimeout(() => (sceneMounted.value = false), 500)
})

// `--peek-offset` es lo que baja la hoja a media altura (en pantalla ancha vale 0: allí cambia el alto, no la posición)
const transform = computed(() => {
  const dy = dragY.value
  if (state.value === 'closed') return 'translateY(105%)'
  // max(0px, …): no se puede arrastrar más arriba de la posición ampliada
  if (state.value === 'peek') return `translateY(max(0px, calc(var(--peek-offset) + ${dy}px)))`
  return `translateY(max(0px, ${dy}px))`
})

let startY = 0

function onPointerDown(event: PointerEvent): void {
  dragging.value = true
  startY = event.clientY
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent): void {
  if (dragging.value) dragY.value = event.clientY - startY
}

function toggleSize(): void {
  state.value = state.value === 'peek' ? 'full' : 'peek'
}

function onPointerUp(): void {
  if (!dragging.value) return
  dragging.value = false
  const dy = dragY.value
  dragY.value = 0
  if (Math.abs(dy) < TAP_THRESHOLD) {
    // Un toque en la cabecera alterna entre media altura y ampliada
    toggleSize()
  } else if (dy > DRAG_THRESHOLD) {
    if (state.value === 'full') state.value = 'peek'
    else navigation.closeMonth()
  } else if (dy < -DRAG_THRESHOLD && state.value === 'peek') {
    state.value = 'full'
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && state.value !== 'closed') navigation.closeMonth()
}
let preloadTimer = 0
onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  preloadTimer = window.setTimeout(() => void loadScene(), PRELOAD_DELAY_MS)
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  window.clearTimeout(preloadTimer)
  window.clearTimeout(unmountTimer)
})
</script>

<template>
  <aside
    class="sheet"
    :class="{ closed: state === 'closed', dragging }"
    :style="{ ...sheetVars, transform }"
    role="dialog"
    :aria-label="shown?.title"
    :aria-hidden="state === 'closed'"
    data-testid="month-panel"
    :data-state="state"
  >
    <header
      class="grab"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <span class="handle" aria-hidden="true" />
      <template v-if="shown">
        <small>Recuerdo {{ shown.id }} · {{ formatDay(shown.date) }}</small>
        <h2>{{ shown.title }}</h2>
      </template>
      <!-- Recuerdos con recorrido en cámara: para repetirlo cuando ya ha acabado o se ha saltado -->
      <button
        v-if="shown?.tour?.length && tour.status === 'idle'"
        type="button"
        class="round replay"
        aria-label="Ver el recorrido otra vez"
        data-testid="tour-replay"
        @pointerdown.stop
        @click="tour.start(shown.id)"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5z" /></svg>
      </button>
      <button
        type="button"
        class="round expand"
        :aria-label="state === 'full' ? 'Reducir' : 'Ampliar'"
        :aria-expanded="state === 'full'"
        @pointerdown.stop
        @click="toggleSize"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 15l6-6 6 6" />
        </svg>
      </button>
      <button type="button" class="round close" aria-label="Cerrar" @pointerdown.stop @click="navigation.closeMonth()">×</button>
    </header>

    <MonthScene v-if="sceneMounted && shown" :key="shown.id" :model-url="shown.model.url" />

    <div v-if="shown" class="body" :class="{ scrollable: state === 'full' }">
      <p v-for="(paragraph, index) in paragraphs" :key="index">{{ paragraph }}</p>
      <figure v-if="shown.poem" class="poem" data-testid="poem">
        <figcaption>{{ shown.poem.title }}</figcaption>
        <p>{{ shown.poem.lines }}</p>
      </figure>
      <div v-if="shown.photos.length" class="photos">
        <img v-for="src in shown.photos" :key="src" :src="src" alt="" loading="lazy" decoding="async" />
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sheet {
  /* A media altura la hoja baja `--peek-offset` (se ve el hueco `--peek-h`); en pantalla ancha ese desplazamiento es 0 y cambia el alto */
  --sheet-h: var(--full-h);
  --peek-offset: calc(var(--full-h) - var(--peek-h));
  /* Alto del modelo en móvil: a media altura deja sitio a una línea de texto; ampliada, el modelo crece */
  --scene-h: clamp(200px, 31dvh, 340px);
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 3;
  display: flex;
  flex-direction: column;
  height: var(--sheet-h);
  border-radius: 22px 22px 0 0;
  /* Sólida: con algo de transparencia se leían las etiquetas del mapa a través del panel. El resplandor cálido de arriba es un degradado sobre el fondo opaco */
  background:
    radial-gradient(120% 55% at 50% 0%, rgb(255 211 107 / 0.09), transparent 70%),
    #0b1020;
  box-shadow:
    0 -8px 36px rgb(0 0 0 / 0.5),
    inset 0 1px 0 rgb(255 255 255 / 0.07);
  transition:
    transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1),
    height 0.45s cubic-bezier(0.2, 0.8, 0.2, 1),
    visibility 0s;
}

.sheet[data-state='full'] {
  --scene-h: clamp(260px, 42dvh, 540px);
}

/* Cerrada: fuera de pantalla y fuera del orden de tabulación, tras acabar la animación */
.sheet.closed {
  visibility: hidden;
  transition:
    transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1),
    height 0.45s cubic-bezier(0.2, 0.8, 0.2, 1),
    visibility 0s 0.45s;
}

/* Mientras se arrastra, la hoja sigue al dedo sin animación */
.sheet.dragging {
  transition: none;
}

.grab {
  position: relative;
  flex: none;
  padding: 0.9rem 1.2rem 0.7rem;
  touch-action: none; /* el arrastre es de la hoja, no del navegador */
  cursor: grab;
  user-select: none;
}

.handle {
  display: block;
  width: 2.6rem;
  height: 4px;
  margin: 0 auto 0.8rem;
  border-radius: 2px;
  background: rgb(244 241 234 / 0.35);
}

/* La fecha, en una pastilla dorada */
small {
  display: inline-block;
  padding: 0.2rem 0.65rem;
  border-radius: 999px;
  background: rgb(255 211 107 / 0.14);
  color: #ffd36b;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

h2 {
  margin: 0.5rem 0 0;
  font-size: 1.5rem;
  font-weight: 650;
  line-height: 1.15;
  text-wrap: balance;
}

.round {
  position: absolute;
  top: 0.9rem;
  display: grid;
  place-items: center;
  width: 2.2rem;
  height: 2.2rem;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.1);
  color: inherit;
  font: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.close {
  right: 0.9rem;
  font-size: 1.4rem;
  line-height: 1;
}

.expand {
  right: 3.6rem;
}

.replay {
  right: 6.3rem;
}

.expand svg {
  transition: transform 0.3s ease;
}

/* Ampliada, la flecha apunta hacia abajo: reduce la hoja */
.sheet[data-state='full'] .expand svg {
  transform: rotate(180deg);
}

.body {
  flex: 1;
  min-height: 0;
  padding: 0 1.2rem max(1.4rem, env(safe-area-inset-bottom));
  overflow: hidden;
  line-height: 1.65;
}

/* A media altura solo asoma el principio del texto: se difumina para que se note que hay más al ampliar */
.sheet[data-state='peek'] .body {
  mask-image: linear-gradient(to bottom, #000 45%, transparent);
}

/* Solo ampliada se desplaza el contenido: así el scroll no compite con el gesto de bajar la hoja */
.body.scrollable {
  overflow-y: auto;
  overscroll-behavior: contain;
}

.body p {
  max-width: 40rem;
  margin: 0 0 1rem;
  color: rgb(244 241 234 / 0.82);
}

/* El primer párrafo es la entrada: algo más grande y más claro */
.body p:first-child {
  font-size: 1.06rem;
  color: #fff;
}

/* El poema: con una raya dorada a la izquierda, en cursiva y con los versos tal cual (saltos de línea) */
.poem {
  margin: 1.6rem 0 1.2rem;
  padding: 0.2rem 0 0.2rem 1rem;
  border-left: 2px solid #ffd36b;
}

.poem figcaption {
  margin-bottom: 0.8rem;
  color: #ffd36b;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.body .poem p {
  margin: 0;
  color: #fff;
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 1.08rem;
  font-style: italic;
  line-height: 1.75;
  white-space: pre-line;
}

.photos {
  display: grid;
  gap: 0.6rem;
}

.photos img {
  width: 100%;
  border-radius: 12px;
}

/* Pantalla ancha: dos columnas, el modelo grande a la izquierda y el recuerdo a la derecha. A media altura la hoja
   mide el hueco que asoma (no se desplaza), así que nada del contenido queda por debajo del borde de la pantalla. */
@media (min-width: 880px) {
  .sheet {
    --scene-h: auto;
    --peek-offset: 0px;
    right: 0;
    left: 0;
    width: min(74rem, calc(100% - 2rem));
    margin-inline: auto;
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }

  .sheet:not([data-state='full']) {
    --sheet-h: var(--peek-h);
  }

  .grab {
    grid-column: 2;
    grid-row: 1;
    padding: 1.7rem 6rem 0.6rem 1.4rem;
    cursor: default;
  }

  .handle {
    display: none;
  }

  h2 {
    font-size: clamp(1.6rem, 2.3vw, 2.2rem);
  }

  .round {
    top: 1.5rem;
  }

  .body {
    grid-column: 2;
    grid-row: 2;
    padding: 0.4rem 1.6rem 1.6rem 1.4rem;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: rgb(244 241 234 / 0.25) transparent;
  }

  .sheet[data-state='peek'] .body {
    mask-image: none;
  }
}
</style>
