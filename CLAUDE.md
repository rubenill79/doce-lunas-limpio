# Demo Interactivo · Vue 3 y Mapbox

Aplicación web interactiva construida con **Vue 3**, **Mapbox GL JS v3**, **Pinia** y **TresJS** para explorar puntos de interés, rutas ferroviarias y escenas 3D sobre un mapa con relieve y edificios extruidos.

## Stack

- Vue 3 + Vite + TypeScript (Composition API, `<script setup>`)
- `mapbox-gl` v3 usado directamente
- Capa `model` nativa de Mapbox GL JS v3 para modelos `.glb` sobre el mapa
- TresJS (`@tresjs/core`, `@tresjs/cientos`) dentro del panel lateral/inferior (`MonthScene.vue`)
- Pinia para la gestión de estado y despliegue en Vercel

## Comandos

```bash
npm install
npm run dev        # servidor de desarrollo
npm run build      # build de producción (incluye type-check)
npm run preview    # previsualizar el build
```

## Estructura

```
src/components/  MapView.vue, MonthPanel.vue, MonthScene.vue, CalendarBar.vue, LockedOverlay.vue
src/map/         setupMap.ts, terrain.ts, models.ts, flyTo.ts
src/stores/      calendar.ts, journey.ts, navigation.ts, places.ts, tour.ts (Pinia)
src/data/        months.ts, journeys.ts, places.json, places.ts
src/config.ts    parámetros del mapa, cámara, recorrido y calendario de ejemplo
scripts/         generadores de modelos .glb y teselas de edificios
public/data/ciudad/  teselas vectoriales gzip de edificios (generadas)
```

## Convenciones y seguridad

- TypeScript estricto, sin `any`.
- El token de Mapbox se configura mediante la variable de entorno `VITE_MAPBOX_TOKEN` (ver `.env.example`).
- No incluir datos personales, credenciales ni información privada en el código ni en los datos de demostración.
