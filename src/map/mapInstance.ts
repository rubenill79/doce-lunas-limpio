import { shallowRef } from 'vue'
import type { Map as MapboxMap } from 'mapbox-gl'

/**
 * El mapa activo, para que otros componentes (editor, viaje en tren) lo usen sin pasarlo por props.
 * `shallowRef`: el objeto Map no debe volverse reactivo (Vue lo envolvería en un Proxy).
 */
export const mapRef = shallowRef<MapboxMap | null>(null)
