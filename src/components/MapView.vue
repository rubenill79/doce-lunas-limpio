<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import type { Map as MapboxMap } from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { jumpToOverview } from '@/map/flyTo'
import { createHalos } from '@/map/halos'
import type { HaloItem, Halos } from '@/map/halos'
import { createMap, styleFromUrl } from '@/map/setupMap'
import { enableTerrain } from '@/map/terrain'
import { addPlacedModels, bindModelClicks, updatePlacedModels } from '@/map/models'
import type { ModelGroup, PlacedModel } from '@/map/models'
import { mapRef } from '@/map/mapInstance'
import { bindStationClicks } from '@/map/stationClicks'
import type { ClickableStation } from '@/map/stationClicks'
import { useCalendarStore } from '@/stores/calendar'
import { useJourneyStore } from '@/stores/journey'
import { usePlacesStore } from '@/stores/places'

const emit = defineEmits<{ select: [id: number]; selectStation: [id: string] }>()

const places = usePlacesStore()
const calendar = useCalendarStore()
const journey = useJourneyStore()
const token = import.meta.env.VITE_MAPBOX_TOKEN
const container = ref<HTMLDivElement | null>(null)
let map: MapboxMap | null = null
let halos: Halos | null = null
let modelsReady = false

const MONTHS_GROUP: ModelGroup = { sourceId: 'months', layerPrefix: 'month-' }

const monthItems = (): PlacedModel[] =>
  places.months.map((m) => ({ key: String(m.id), coords: m.coords, model: m.model }))

const haloItems = (): HaloItem[] =>
  places.months.map((m) => ({ id: m.id, coords: m.coords, unlocked: calendar.isUnlocked(m.id), model: m.model }))

/**
 * Estaciones que se pueden tocar: las de viajes ya desbloqueados. Sin modelo propio, su edificio es el del
 * mapa (ver map/stationClicks.ts). Con el editor abierto un toque sirve para colocar, no para abrirlas.
 */
const clickableStations = (): ClickableStation[] =>
  places.editing ? [] : places.stations.filter((s) => journey.visibleStationIds.has(s.id))

onMounted(() => {
  if (!token || !container.value) return
  const m = createMap(container.value, token, styleFromUrl())
  map = m
  mapRef.value = m
  // Solo en desarrollo: acceso desde la consola y las pruebas automáticas (se elimina del build)
  if (import.meta.env.DEV) Object.assign(window, { __map: m })

  // Se arranca en la vista general. Se hace antes del primer fotograma (el estilo aún no ha cargado)
  // para que no se vea un instante otro encuadre, y antes de crear los halos, que dependen del zoom.
  jumpToOverview(m, places.allPoints)

  // A zoom bajo los modelos no se ven: cada mes se representa con un halo (ver map/halos.ts)
  halos = createHalos(m, (id) => {
    if (!places.editing) emit('select', id)
  })
  halos.update(haloItems())
  halos.setActive(calendar.activeId)
  halos.setEditing(places.editing)

  m.on('style.load', () => {
    enableTerrain(m)
    const monthLayers = addPlacedModels(m, MONTHS_GROUP, monthItems())
    modelsReady = true

    bindModelClicks(m, [
      // Con el editor abierto, un clic en el mapa sirve para colocar, no para abrir meses
      {
        layerIds: monthLayers,
        onSelect: (key) => {
          if (!places.editing) emit('select', Number(key))
        },
      },
    ])
    // Después de los modelos: ambos tocan el cursor y el de las estaciones solo lo enciende
    bindStationClicks(m, clickableStations, (id) => emit('selectStation', id))
  })
})

// Cambios del editor (o de cualquier ajuste): reflejarlos en el mapa al momento
watch(
  () => places.months,
  () => map && modelsReady && updatePlacedModels(map, MONTHS_GROUP, monthItems()),
)
watch([() => places.months, () => calendar.unlockedIds], () => halos?.update(haloItems()))
watch(
  () => calendar.activeId,
  (id) => halos?.setActive(id),
)
watch(
  () => places.editing,
  (editing) => halos?.setEditing(editing),
)

// map.remove() libera el contexto WebGL y todos los listeners del mapa
onUnmounted(() => {
  halos?.destroy()
  halos = null
  map?.remove()
  map = null
  mapRef.value = null
})
</script>

<template>
  <div v-if="!token" class="missing-token">
    <p>
      Falta <code>VITE_MAPBOX_TOKEN</code>.<br />
      Copia <code>.env.example</code> a <code>.env</code>, pega tu token público (<code>pk.…</code>) y reinicia
      <code>npm run dev</code>.
    </p>
  </div>
  <div v-else ref="container" class="map" />
</template>

<style scoped>
.map {
  position: absolute;
  inset: 0;
}

.missing-token {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 1.5rem;
  text-align: center;
  line-height: 1.6;
}

code {
  background: rgb(255 255 255 / 0.1);
  padding: 0.1em 0.4em;
  border-radius: 4px;
}
</style>
