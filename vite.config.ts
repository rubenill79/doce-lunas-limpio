import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { templateCompilerOptions } from '@tresjs/core'
import { cityTilesPlugin } from './vite-plugins/city-tiles'
import { placesPlugin } from './vite-plugins/places'

export default defineConfig({
  // templateCompilerOptions: que el compilador de Vue reconozca las etiquetas <Tres…> de la escena del panel
  plugins: [vue(templateCompilerOptions), placesPlugin(), cityTilesPlugin()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // Permite abrir el dev server desde el móvil en la misma red wifi
  server: { host: true },
})
