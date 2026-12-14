# Doce Recuerdos (`doce-recuerdos`)

Proyecto web personal e interactivo creado como regalo de primer aniversario de relación. Funciona como un calendario de adviento de 12 meses repartidos en 12 días: cada día se desbloquea un hito correspondiente a un mes de la relación sobre un mapa satélite en 3D de la zona donde vivimos, con modelos 3D geolocalizados y una escena interactiva en el panel de cada mes.

---

## 1. Concepto y cómo funciona

### Mecánica de calendario (días 1 a 12)
- La fecha de inicio del calendario y los parámetros principales se configuran en `src/config.ts` (el día 12 corresponde al aniversario / pantalla final o mensaje especial).
- Los días futuros aparecen bloqueados; el día actual y los días pasados se pueden abrir.
- Incluye un modo preview / admin (activable mediante query param o tecla oculta, sin que resulte obvio para el usuario final) para revisar los 12 meses sin esperar a las fechas de desbloqueo.

### Mapa 3D y modelos geolocalizados
- El eje visual es un mapa satélite 3D (`mapbox://styles/mapbox/satellite-streets-v12`) con relieve real (`mapbox-terrain-dem-v1` y `map.setTerrain({ exaggeration: ~1.3 })`), capa `sky` para horizonte/atmósfera y cámara inclinada (pitch de 60–75°) con controles acotados para evitar que el usuario se pierda.
- Cada uno de los 12 meses tiene asignado un modelo `.glb` colocado en sus coordenadas (`[lng, lat]`) mediante la capa `model` nativa de Mapbox GL JS v3, con control de escala, rotación y elevación sobre el terreno.
- Los meses bloqueados se muestran apagados, atenuados o como silueta; los desbloqueados lucen a todo color y con animación suave. Al desbloquear un día se aplica un efecto visual (aparición, escala, destello).

### Interacción y recorrido
- Al pulsar/tocar un modelo o mes, la cámara realiza un `map.flyTo` cinemático hacia su ubicación.
- Se abre un panel/modal con el recuerdo del mes: texto, fotografía(s) y una escena 3D con el modelo girando, luces y partículas renderizada con TresJS (`@tresjs/core` + `@tresjs/cientos`), separada de la cámara del mapa.
- Existe vista general con los 12 hitos y botón para regresar a ella, además de una pantalla final especial en el día 12 / aniversario.

### Edificios 3D de ciudad (`public/data/ciudad/`)
- Teselas vectoriales comprimidas con gzip de edificios de Madrid, Alcobendas, Sanse, Algete y Sevilla, generadas a partir de datos de OpenStreetMap (bajo licencia ODbL, acreditada en la fuente del mapa).
- Las teselas ya generadas no se editan a mano. Para regenerarlas:
  ```bash
  node scripts/build-city-buildings.mjs --cache
  ```
  *(La primera ejecución puede tardar entre 20 y 30 minutos).* Tras generarse, se copian a `CITY_BUILDINGS_BOUNDS` en `src/config.ts` los límites que imprime el script.
- El nivel de detalle por zoom (cantidad de edificios por nivel) se controla en la tabla LOD dentro de `scripts/build-city-buildings.mjs` (clave si en móvil el rendimiento va ajustado).
- Se sirven con `Content-Encoding: gzip` mediante `vercel.json` en producción y `vite-plugins/city-tiles.ts` en desarrollo (`dev`) y `preview`.

---

## 2. Stack tecnológico y arquitectura

- **Framework y lenguaje:** Vue 3 + Vite + TypeScript estricto (Composition API con `<script setup>`, sin `any`).
- **Mapa y modelos 3D en el mapa:** `mapbox-gl` v3 usado directamente (sin wrappers de Vue), utilizando la capa `model` nativa de Mapbox GL JS v3 para cargar `.glb` integrados con terreno, iluminación y oclusión (sin Three.js superpuesto al mapa).
- **Escena 3D del recuerdo:** TresJS (`@tresjs/core` + `@tresjs/cientos`) exclusivamente dentro del panel de cada mes (`MonthScene.vue`), evitando sincronizar cámaras entre el mapa y la escena del detalle.
- **Estado global:** Pinia (`src/stores/calendar.ts`) para día desbloqueado, mes activo y estado de cámara.
- **Animaciones de UI (opcional):** GSAP para animaciones de interfaz y transiciones.
- **Despliegue:** Vercel.

---

## 3. Estructura del proyecto

```text
doce-recuerdos/
├─ src/
│  ├─ components/
│  │  ├─ MapView.vue          # Vista principal del mapa 3D
│  │  ├─ MonthPanel.vue       # Panel/modal del recuerdo del mes
│  │  ├─ MonthScene.vue       # Escena TresJS dentro del panel del mes
│  │  ├─ CalendarBar.vue      # Barra/selector de los 12 días/meses
│  │  └─ LockedOverlay.vue      # Estado/aviso para hitos aún bloqueados
│  ├─ map/
│  │  ├─ setupMap.ts          # Inicialización del mapa, estilo, sky y límites
│  │  ├─ terrain.ts           # Configuración del terreno DEM y exageración
│  │  ├─ models.ts            # Gestión de la capa model y modelos .glb
│  │  └─ flyTo.ts             # Movimientos cinemáticos y vista general
│  ├─ stores/
│  │  └─ calendar.ts          # Store de Pinia (desbloqueo, mes activo, cámara)
│  ├─ data/
│  │  └─ months.ts            # Los 12 hitos: único lugar para editar contenido
│  ├─ config.ts                # Fecha de inicio, centro, zoom, preview, bounds edificios
│  └─ assets/                  # Modelos .glb y fotos
├─ public/
│  └─ data/ciudad/            # Teselas vectoriales .gz de edificios (generadas)
├─ scripts/
│  ├─ build-*-glb.mjs         # Generadores de modelos 3D .glb a mano
│  └─ build-city-buildings.mjs  # Generador de edificios 3D desde OpenStreetMap
├─ vite-plugins/
│  └─ city-tiles.ts           # Servicio de teselas .gz en dev y preview
├─ vercel.json                # Configuración de despliegue y cabeceras gzip
├─ .env.example               # Plantilla con VITE_MAPBOX_TOKEN=
├─ PLAN.md                    # Plan detallado, fases y decisiones
└─ README.md
```

---

## 4. Modelo de datos (`MonthEntry`)

Tipado estricto en TypeScript y reutilizado en el proyecto (definido en `src/data/months.ts`):

```ts
interface MonthEntry {
  id: number // 1..12
  title: string
  date: string // fecha de desbloqueo ISO
  coords: [number, number] // [lng, lat]
  text: string
  photos: string[]
  model: {
    url: string // ruta al .glb
    scale: number
    rotation?: [number, number, number]
    elevation?: number
  }
  camera?: {
    zoom: number
    pitch: number
    bearing: number
  }
}
```

---

## 5. Convenciones y reglas importantes

### Convenciones de código
- **TypeScript estricto:** prohibido `any`; tipar `MonthEntry` y reutilizarlo.
- **Separación de responsabilidades:** componentes pequeños (un archivo por componente). La lógica de mapa y modelos vive en `src/map/`, nunca dentro de los `.vue`.
- **Fuente única de contenido:** textos, fotos, coordenadas y modelos van solo en `src/data/months.ts` (nunca hardcodeados en componentes).
- **Comentarios:** explicar lo poco obvio, especialmente la colocación de modelos (coordenadas, escala, rotación, elevación) y la matemática de coordenadas.
- **Limpieza de recursos:** liberar en `onUnmounted` el mapa (`map.remove()`), listeners y la escena de TresJS.
- **Commits:** pequeños, descriptivos y redactados en español.

### Reglas clave
- **Móvil primero:** se abrirá desde el teléfono; validar siempre gestos táctiles, rendimiento y diseño responsive.
- **Rendimiento y peso:** modelos `.glb` ligeros y comprimidos (`Draco` / `meshopt`) y fotos optimizadas (son 12 modelos en el mapa, cuidar polígonos y texturas).
- **Seguridad y secretos:** `VITE_MAPBOX_TOKEN` se configura en `.env` (ignorado por Git) y en variables de entorno de Vercel; solo se commitea `.env.example`. Nunca escribir el token en el código ni en commits, y restringirlo por URL en el panel de Mapbox.
- **Privacidad:** repositorio privado y contenido íntimo/personal; no subir fotos ni textos reales a servicios externos. Considerar protección sencilla de acceso (contraseña o enlace no listado) si aplica.

---

## 6. Plan de fases y estado de preparación

### Fases previstas
1. **Setup:** Vite + Vue 3 + TS + Pinia, `.env.example`, configuración base.
2. **Mapa base:** estilo satélite + terreno 3D + `sky` + cámara inclinada centrada en la zona.
3. **Prueba de capa `model`:** verificar soporte en la documentación de la versión instalada de Mapbox GL JS v3 (carga `.glb`, escala/rotación, animaciones, clic, terreno), anclar un `.glb` de ejemplo y validar en móvil (con plan B documentado en `PLAN.md` si hiciera falta: combinar `fill-extrusion` + marcadores HTML con Vue, o custom layer con Three.js / Threebox).
4. **Datos + modelos:** `months.ts` con 12 hitos de ejemplo y un modelo por hito.
5. **Calendario + estado:** bloqueo por fecha, modo preview y store de Pinia.
6. **UX:** `flyTo` cinemático, panel de recuerdo, vista general y transiciones.
7. **Escena TresJS:** vista 3D en `MonthScene.vue` dentro del panel de cada mes.
8. **Pulido móvil y rendimiento:** ajuste de LOD, gestos táctiles y optimización de assets.
9. **Contenido real:** incorporación de datos definitivos.
10. **Despliegue:** subida a Vercel, restricción de token por URL y acceso privado.
11. **Pantalla final:** sorpresa o mensaje especial del día 12 / aniversario.

### Datos pendientes por aportar (mientras tanto, placeholders de ejemplo)
- Token público de Mapbox (`VITE_MAPBOX_TOKEN`, `pk....`).
- Coordenadas del centro del mapa y de cada uno de los 12 hitos (`[lng, lat]`).
- Fecha exacta de inicio del calendario (siendo el día 12 el aniversario).
- Textos y fotografías de los 12 meses.
- Estilo visual / paleta (p. ej., romántico, cálido, nocturno).
- Modelo 3D `.glb` para cada mes y su procedencia (creación propia o descarga con licencia libre, como Sketchfab o Poly Pizza).

---

## 7. Puesta en marcha en local

Instalar dependencias:
```bash
npm install
```

Crear el archivo de entorno a partir de `.env.example` y añadir tu token público de Mapbox:
```bash
cp .env.example .env
VITE_MAPBOX_TOKEN=pk.tu_token_publico_aqui
```

Arrancar el servidor de desarrollo:
```bash
npm run dev
```