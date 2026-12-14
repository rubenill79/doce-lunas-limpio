# Demo Interactivo — Documentación técnica

## 1. Resumen

Aplicación de demostración con **Vue 3**, **TypeScript**, **Pinia**, **Mapbox GL JS v3** y **TresJS**, diseñada para mostrar:

- Visualización de mapa con terreno 3D (`mapbox-terrain-dem-v1`), iluminación ambiental y edificios extruidos.
- Colocación de modelos `.glb` georreferenciados mediante la capa `model` de Mapbox GL JS v3.
- Panel interactivo con vista 3D del modelo en TresJS (`MonthScene.vue`), fichas descriptivas y recorrido guiado por ubicaciones (`map/tour.ts`).
- Navegación entre hitos, estaciones y rutas en tren (`src/data/journeys.ts`).

## 2. Configuración

- Crea un archivo `.env` a partir de `.env.example` y define `VITE_MAPBOX_TOKEN` con tu token público de Mapbox.
- Al desplegar en Vercel, configura `VITE_MAPBOX_TOKEN` en las variables de entorno del proyecto.
