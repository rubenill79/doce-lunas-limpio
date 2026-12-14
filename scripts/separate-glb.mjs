// Separa las caras de distinto material que coinciden en un mismo plano de un .glb que ya existe (el parpadeo de
// colores o z-fighting). Los modelos con generador (scripts/build-*-glb.mjs) ya lo hacen solos al exportar; esto sirve
// para los que no tienen (tren, estación) y para comprobar cualquiera.
//
// Uso:  node scripts/separate-glb.mjs [--check] public/models/train.glb [otro.glb ...]
//       --check  solo cuenta los conflictos, sin escribir nada

import { readFileSync, writeFileSync } from 'node:fs'
import { packGlb, parseGlb } from './lib/glb.mjs'
import { separateCoplanar } from './lib/coplanar.mjs'

const args = process.argv.slice(2)
const check = args.includes('--check')
for (const file of args.filter((a) => !a.startsWith('--'))) {
  const { base, primitives } = parseGlb(readFileSync(file))
  const { primitives: fixed, moved, pairs } = separateCoplanar(primitives)
  console.log(`${file}: ${pairs} parejas de caras de distinto material en el mismo plano, ${moved} caras adelantadas`)
  if (!check && moved) writeFileSync(file, packGlb(base, fixed))
}
