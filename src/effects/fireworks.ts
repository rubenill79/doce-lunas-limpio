// Fuegos artificiales en un lienzo 2D, sin dependencias: cohetes que suben desde el borde inferior de la pantalla y
// estallan alrededor de un punto (el recuerdo), con chispas que dejan estela, y un corazón de remate.
// Es un efecto de pantalla, no del mapa: no usa Mapbox ni TresJS. Las medidas están en píxeles CSS.

type RGB = readonly [number, number, number]

const GOLD: RGB = [255, 211, 107] // el dorado de la web
const ROSE: RGB = [255, 138, 166]
const PALETTE: readonly RGB[] = [GOLD, ROSE, [127, 168, 255], [255, 244, 214], [196, 154, 255]]

/** Instante (s desde el inicio) en que sale cada uno de los cohetes de la ronda; el corazón sale aparte. */
const LAUNCHES_S = [0, 0.22, 0.45, 0.7, 0.95, 1.2, 1.45]
const HEART_LAUNCH_S = 1.35
/** Pequeños estallidos finales, alrededor del corazón. */
const FINALE_LAUNCHES_S = [1.75, 1.9, 2.05]

/** Las chispas frenan con el aire: recorren ≈ velocidad / DRAG píxeles. De ahí sale la velocidad que da un radio. */
const DRAG = 1.7
const SPEED_PER_RADIUS = DRAG / 0.95
const MAX_FRAME_S = 0.05

/** Dónde estallan: el centro de la zona y su tamaño útil (lo que no tapa la hoja inferior). */
export interface FireworksArea {
  cx: number
  cy: number
  width: number
  height: number
}

type BurstKind = 'peonia' | 'anillo' | 'corazon'

interface Burst {
  kind: BurstKind
  /** Radio final aproximado (px) */
  radius: number
  color: RGB
  /** Segundo color (en el corazón, el interior) */
  accent?: RGB
}

interface Spark {
  x: number
  y: number
  px: number
  py: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  gravity: number
  color: RGB
}

interface Rocket {
  x0: number
  y0: number
  x1: number
  y1: number
  age: number
  duration: number
  burst: Burst
}

interface Flash {
  x: number
  y: number
  age: number
  radius: number
  color: RGB
}

interface Launch {
  at: number
  x: number
  y: number
  targetX: number
  targetY: number
  burst: Burst
}

const FLASH_S = 0.22

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))
const between = (min: number, max: number): number => min + Math.random() * (max - min)
const rgba = ([r, g, b]: RGB, a: number): string => `rgba(${r},${g},${b},${a.toFixed(3)})`

export class Fireworks {
  private readonly ctx: CanvasRenderingContext2D
  private readonly observer: ResizeObserver
  private width = 0
  private height = 0
  private dpr = 1
  /** Escala de las chispas y los radios según el tamaño de la zona */
  private scale = 1
  private sparks: Spark[] = []
  private rockets: Rocket[] = []
  private flashes: Flash[] = []
  private queue: Launch[] = []
  private clock = 0
  private last = 0
  private raf = 0

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D no disponible')
    this.ctx = ctx
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(canvas)
    this.resize()
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect()
    // Las chispas son luz difusa: con más de 1,5x de densidad no se nota y el lienzo (a pantalla completa) costaría mucho
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    this.width = rect.width
    this.height = rect.height
    this.canvas.width = Math.max(1, Math.round(rect.width * this.dpr))
    this.canvas.height = Math.max(1, Math.round(rect.height * this.dpr))
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
  }

  /** Empieza un espectáculo nuevo (si había uno en marcha, lo corta). */
  celebrate(area: FireworksArea): void {
    this.cancel()
    this.scale = clamp(Math.min(area.width, area.height * 1.1) / 420, 0.8, 1.7)
    const k = this.scale

    // Siete estallidos repartidos en corona alrededor del recuerdo (algo achatada: la hoja tapa lo de abajo)
    const turn = Math.random() * Math.PI * 2
    const colors = [...PALETTE].sort(() => Math.random() - 0.5)
    LAUNCHES_S.forEach((at, i) => {
      const angle = turn + (i / LAUNCHES_S.length) * Math.PI * 2 + between(-0.25, 0.25)
      const reach = between(95, 190) * k
      this.enqueue(
        at,
        clamp(area.cx + Math.cos(angle) * reach * 1.15, 24, this.width - 24),
        clamp(area.cy + Math.sin(angle) * reach * 0.75, 36, area.height - 24),
        { kind: i % 3 === 0 ? 'anillo' : 'peonia', radius: between(70, 118) * k, color: colors[i % colors.length]! },
      )
    })

    // El corazón de remate, justo sobre el recuerdo: rosa por fuera y dorado dentro
    this.enqueue(HEART_LAUNCH_S, area.cx, area.cy - 8 * k, { kind: 'corazon', radius: 105 * k, color: ROSE, accent: GOLD })
    // Y unos destellos pequeños que cierran
    FINALE_LAUNCHES_S.forEach((at, i) => {
      const side = i % 2 === 0 ? -1 : 1
      this.enqueue(at, clamp(area.cx + side * between(110, 160) * k, 24, this.width - 24), clamp(area.cy - between(20, 60) * k, 36, area.height - 24), {
        kind: 'peonia',
        radius: between(48, 70) * k,
        color: i === 1 ? PALETTE[3]! : GOLD,
      })
    })

    this.queue.sort((a, b) => a.at - b.at)
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  /** Corta el espectáculo y deja el lienzo limpio. */
  cancel(): void {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.sparks = []
    this.rockets = []
    this.flashes = []
    this.queue = []
    this.clock = 0
    this.clear()
  }

  dispose(): void {
    this.cancel()
    this.observer.disconnect()
  }

  private enqueue(at: number, targetX: number, targetY: number, burst: Burst): void {
    this.queue.push({ at, x: clamp(targetX + between(-50, 50), 12, this.width - 12), y: this.height + 12, targetX, targetY, burst })
  }

  private clear(): void {
    this.ctx.globalCompositeOperation = 'source-over'
    this.ctx.clearRect(0, 0, this.width, this.height)
  }

  private readonly frame = (now: number): void => {
    const dt = Math.min((now - this.last) / 1000, MAX_FRAME_S)
    this.last = now
    this.clock += dt
    this.launchDue()
    this.step(dt)
    this.draw()
    if (this.sparks.length || this.rockets.length || this.flashes.length || this.queue.length) this.raf = requestAnimationFrame(this.frame)
    else {
      this.raf = 0
      this.clear() // el desvanecido deja un velo casi invisible que no llega a borrarse: se limpia del todo al acabar
    }
  }

  private launchDue(): void {
    while (this.queue.length && this.queue[0]!.at <= this.clock) {
      const l = this.queue.shift()!
      // Cuanto más lejos el destino, más tarda el cohete: ~0,6 s para 100 px y algo más de 1 s para una pantalla entera
      const duration = 0.5 + (0.6 * (l.y - l.targetY)) / 900
      this.rockets.push({ x0: l.x, y0: l.y, x1: l.targetX, y1: l.targetY, age: 0, duration, burst: l.burst })
    }
  }

  private step(dt: number): void {
    const k = this.scale
    for (const rocket of this.rockets) {
      rocket.age += dt
      if (rocket.age >= rocket.duration) {
        this.explode(rocket.burst, rocket.x1, rocket.y1)
        continue
      }
      // Sube frenando (se ve cómo pierde fuerza antes de estallar) y suelta chispas de estela
      const u = rocket.age / rocket.duration
      const eased = 1 - (1 - u) * (1 - u)
      const x = rocket.x0 + (rocket.x1 - rocket.x0) * eased
      const y = rocket.y0 + (rocket.y1 - rocket.y0) * eased
      for (let i = 0; i < 2; i++) {
        this.sparks.push({ x, y, px: x, py: y, vx: between(-14, 14) * k, vy: between(10, 40) * k, age: 0, life: between(0.25, 0.45), size: 1.4 * k, gravity: 30 * k, color: GOLD })
      }
    }
    this.rockets = this.rockets.filter((r) => r.age < r.duration)

    const air = Math.exp(-DRAG * dt)
    for (const s of this.sparks) {
      s.age += dt
      s.px = s.x
      s.py = s.y
      s.vx *= air
      s.vy = s.vy * air + s.gravity * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life)
    for (const f of this.flashes) f.age += dt
    this.flashes = this.flashes.filter((f) => f.age < FLASH_S)
  }

  private explode(b: Burst, x: number, y: number): void {
    const k = this.scale
    this.flashes.push({ x, y, age: 0, radius: b.radius * 1.3, color: b.color })
    const add = (vx: number, vy: number, color: RGB, life: number, gravity: number): void => {
      this.sparks.push({ x, y, px: x, py: y, vx, vy, age: 0, life, size: 2.3 * k, gravity: gravity * k, color })
    }
    const speed = b.radius * SPEED_PER_RADIUS

    if (b.kind === 'peonia') {
      // Esfera: la mayoría de las chispas en la cáscara exterior, otras por dentro
      for (let i = 0; i < 72; i++) {
        const angle = Math.random() * Math.PI * 2
        const v = speed * (i % 4 === 0 ? between(0.3, 0.8) : between(0.85, 1))
        add(Math.cos(angle) * v, Math.sin(angle) * v, i % 9 === 0 ? PALETTE[3]! : b.color, between(1.2, 2.1), 140)
      }
    } else if (b.kind === 'anillo') {
      // Anillo inclinado: una elipse girada un ángulo al azar
      const tilt = Math.random() * Math.PI
      const flat = between(0.35, 0.55)
      for (let i = 0; i < 56; i++) {
        const angle = (i / 56) * Math.PI * 2
        const ex = Math.cos(angle) * speed
        const ey = Math.sin(angle) * speed * flat
        add(ex * Math.cos(tilt) - ey * Math.sin(tilt), ex * Math.sin(tilt) + ey * Math.cos(tilt), b.color, between(1.3, 1.9), 90)
      }
    } else {
      // Corazón: la curva clásica, con poca gravedad para que no se deforme mientras se abre y se apaga
      const heart = (t: number): [number, number] => [
        16 * Math.sin(t) ** 3,
        -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)),
      ]
      for (let i = 0; i < 90; i++) {
        const [hx, hy] = heart((i / 90) * Math.PI * 2)
        add((hx / 17) * speed, (hy / 17) * speed, b.color, between(1.7, 2.1), 22)
      }
      for (let i = 0; i < 36; i++) {
        const [hx, hy] = heart((i / 36) * Math.PI * 2)
        add((hx / 17) * speed * 0.55, (hy / 17) * speed * 0.55, b.accent ?? GOLD, between(1.7, 2.1), 22)
      }
    }
  }

  private draw(): void {
    const ctx = this.ctx
    // Cada fotograma se apaga un poco lo anterior: así las chispas dejan estela
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = 'rgba(0,0,0,0.24)'
    ctx.fillRect(0, 0, this.width, this.height)
    ctx.globalCompositeOperation = 'lighter'

    for (const f of this.flashes) {
      const strength = 1 - f.age / FLASH_S
      const glow = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius)
      glow.addColorStop(0, rgba(f.color, 0.45 * strength))
      glow.addColorStop(1, rgba(f.color, 0))
      ctx.fillStyle = glow
      ctx.fillRect(f.x - f.radius, f.y - f.radius, f.radius * 2, f.radius * 2)
    }

    ctx.lineCap = 'round'
    for (const s of this.sparks) {
      const fade = 1 - s.age / s.life
      // Al final de su vida titilan
      const alpha = fade * fade * (fade < 0.4 ? between(0.55, 1) : 1)
      ctx.strokeStyle = rgba(s.color, alpha)
      ctx.lineWidth = Math.max(0.6, s.size * (0.5 + 0.5 * fade))
      ctx.beginPath()
      ctx.moveTo(s.px, s.py)
      ctx.lineTo(s.x, s.y)
      ctx.stroke()
    }

    // Los cohetes: un punto brillante
    ctx.fillStyle = rgba(GOLD, 1)
    for (const r of this.rockets) {
      const u = r.age / r.duration
      const eased = 1 - (1 - u) * (1 - u)
      ctx.beginPath()
      ctx.arc(r.x0 + (r.x1 - r.x0) * eased, r.y0 + (r.y1 - r.y0) * eased, 2.4 * this.scale, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}
