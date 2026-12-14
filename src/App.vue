<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted } from 'vue'
import CalendarBar from '@/components/CalendarBar.vue'
import FireworksOverlay from '@/components/FireworksOverlay.vue'
import LockedOverlay from '@/components/LockedOverlay.vue'
import MapView from '@/components/MapView.vue'
import MonthPanel from '@/components/MonthPanel.vue'
import StationPrompt from '@/components/StationPrompt.vue'
import TourBanner from '@/components/TourBanner.vue'
import { useCalendarStore } from '@/stores/calendar'
import { useJourneyStore } from '@/stores/journey'
import { useNavigationStore } from '@/stores/navigation'
import { usePlacesStore } from '@/stores/places'

const calendar = useCalendarStore()
const journey = useJourneyStore()
const navigation = useNavigationStore()
const places = usePlacesStore()

// El editor solo existe en desarrollo: en el build esta rama se elimina y el panel no se incluye
const EditorPanel = import.meta.env.DEV ? defineAsyncComponent(() => import('@/components/EditorPanel.vue')) : null

/** La hoja del recuerdo ocupa el sitio de la barra: mientras está abierta, la barra se oculta. */
const sheetOpen = computed(() => !!calendar.activeMonth && calendar.isUnlocked(calendar.activeMonth.id))

// Al volver a la pestaña (p. ej. al abrirla en el móvil al día siguiente) se recalcula el día
function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') calendar.refreshToday()
}
onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))
onUnmounted(() => document.removeEventListener('visibilitychange', onVisibilityChange))
</script>

<template>
  <MapView @select="navigation.goToMonth" @select-station="journey.openStation" />
  <!-- Fuegos artificiales al llegar la cámara a un recuerdo (por debajo de la hoja) -->
  <FireworksOverlay />
  <component :is="EditorPanel" v-if="EditorPanel && places.editing" />

  <!-- Parte inferior: aviso de bloqueo y tarjeta de estación encima de la barra de recuerdos -->
  <div class="dock">
    <LockedOverlay />
    <StationPrompt />
    <CalendarBar v-if="journey.status === 'idle' && !sheetOpen" />
  </div>

  <MonthPanel />
  <!-- Recorrido en cámara de un recuerdo: arriba, porque abajo va la hoja con el texto -->
  <TourBanner />
</template>

<style scoped>
.dock {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  /* Deja libre el logo y la atribución de Mapbox, que hay que mantener visibles */
  padding: 0 1rem calc(env(safe-area-inset-bottom) + 2.8rem);
  pointer-events: none;
}

/* El contenedor no bloquea el mapa: solo reciben toques sus hijos */
.dock > :deep(*) {
  pointer-events: auto;
}
</style>
