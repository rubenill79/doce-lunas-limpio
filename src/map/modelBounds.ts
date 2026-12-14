// Medidas de un .glb leídas de su propia cabecera: no hace falta cargar el modelo entero ni mantener una tabla a mano de alturas.

interface GltfJson {
  meshes?: { primitives: { attributes: Record<string, number> }[] }[]
  accessors?: { max?: number[] }[]
}

const heights = new Map<string, Promise<number>>()

async function readHeight(url: string): Promise<number> {
  const response = await fetch(`${import.meta.env.BASE_URL}${url}`)
  const buffer = await response.arrayBuffer()
  // .glb: cabecera de 12 bytes, luego el trozo JSON (longitud en el byte 12, datos desde el 20)
  const jsonLength = new DataView(buffer).getUint32(12, true)
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength))) as GltfJson
  let top = 0
  // En glTF Y es arriba: la altura del modelo es el mayor Y de las posiciones de todas sus mallas
  for (const mesh of gltf.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      const position = primitive.attributes.POSITION
      const max = position === undefined ? undefined : gltf.accessors?.[position]?.max
      if (max?.[1] !== undefined) top = Math.max(top, max[1])
    }
  }
  return top
}

/** Altura del modelo (en sus unidades, sin escala) o 0 si no se puede leer. Se lee una sola vez por modelo. */
export function modelHeight(url: string): Promise<number> {
  let height = heights.get(url)
  if (!height) {
    height = readHeight(url).catch(() => 0)
    heights.set(url, height)
  }
  return height
}
