import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

// Las teselas de edificios de las ciudades (public/data/ciudad/**/*.pbf) se guardan ya comprimidas con gzip: ocupan
// 3-4 veces menos y Vercel no comprime este tipo de archivo por su cuenta. Para que el navegador las descomprima hay
// que servirlas con `Content-Encoding: gzip`: en producción lo hace vercel.json y aquí, en el servidor de desarrollo
// y en `vite preview`, este plugin (que solo toca esa carpeta).

const TILES = /\/data\/ciudad\/.+\.pbf$/

function gzipHeaders(req: IncomingMessage, res: ServerResponse, next: () => void): void {
  if (TILES.test((req.url ?? '').split('?')[0])) {
    res.setHeader('Content-Encoding', 'gzip')
    res.setHeader('Content-Type', 'application/x-protobuf')
  }
  next()
}

export function cityTilesPlugin(): Plugin {
  return {
    name: 'diez-recuerdos:city-tiles',
    configureServer(server) {
      server.middlewares.use(gzipHeaders)
    },
    configurePreviewServer(server) {
      server.middlewares.use(gzipHeaders)
    },
  }
}
