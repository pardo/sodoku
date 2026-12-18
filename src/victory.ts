import { ref } from 'vue'
import { Fireball } from './fireball'
import { vibrate } from './sound'

/** The "Solved!" card is showing. */
export const celebrating = ref(false)

const GRAVITY = 2400 // px/s², in the page's own (unzoomed) pixels
const ZOOM = 0.5
const SHAKE = 1000 // ms of trembling before the singularity opens
const PULL = 1500 // ms of being pulled into the singularity before the burst
const CHARGE = SHAKE + PULL
const FALL = 2600 // ms of falling before the puzzle reassembles
const BURN = 1.3 // seconds the flying pieces keep burning

interface Piece {
  el: HTMLElement
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  vrot: number
  flip: number
  vflip: number
  delay: number
  /** When it starts falling into the singularity, as a fraction of the pull; and its size then. */
  pull: number
  scale: number
  /** Its own way of falling in: how far round it swirls, how it spins, how fast it accelerates, and its wobble. */
  swirl: number
  spin: number
  curve: number
  wobble: number
  phase: number
  /** Whether it burns (text does not), its size and its starting centre. */
  color: string | null
  size: number
  cx: number
  cy: number
  /** Recent on-screen centres, for the flame's tail. */
  path: { x: number, y: number, t: number }[]
}

let frame = 0
let timers: number[] = []
let pieces: Piece[] = []
let effects: HTMLElement[] = []
let fireCanvas: CanvasRenderingContext2D | null = null
let fire: Fireball | null = null

const rand = (min: number, max: number) => min + Math.random() * (max - min)
const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })

/** Shake harder and harder, then blow the board apart, zoom the camera out and let every piece fall. */
export function explode () {
  stop()
  const screen = document.getElementById('app')
  const app = document.querySelector<HTMLElement>('.app')
  const board = document.querySelector<HTMLElement>('.board')
  if (!screen || !app || !board) return

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    celebrating.value = true
    return
  }

  const origin = center(board.getBoundingClientRect())
  const make = (el: HTMLElement, kind: 'cell' | 'pad' | 'ui'): Piece => {
    const c = center(el.getBoundingClientRect())
    const dx = c.x - origin.x
    const dy = c.y - origin.y
    const dist = Math.hypot(dx, dy) || 1
    const piece: Piece = { el, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vrot: rand(-1300, 1300), flip: 0, vflip: rand(-900, 900), delay: 0, pull: 0, scale: 1, swirl: rand(1.4, 3.6) * (Math.random() < 0.85 ? 1 : -0.4), spin: rand(-540, 540), curve: rand(1.9, 3.4), wobble: rand(6, 26), phase: rand(0, Math.PI * 2), color: null, size: 0, cx: c.x, cy: c.y, path: [] }
    // Everything ends up at the singularity, so the burst throws pieces out roughly the way they came in.
    const angle = Math.atan2(dy, dx) + rand(-1, 1)
    let speed = rand(700, 1400)
    // The middle of the board falls in first, then the edges, then the rest of the page.
    piece.pull = Math.min(dist / 300, 1) * 0.3 + rand(-0.05, 0.08)
    if (kind === 'pad') {
      speed = rand(500, 1000)
      piece.pull = rand(0.3, 0.4)
      piece.delay = rand(0, 0.06)
    } else if (kind === 'ui') {
      speed = rand(400, 800)
      piece.pull = rand(0.35, 0.45)
      piece.vrot = rand(-500, 500)
      piece.delay = rand(0.02, 0.12)
    }
    piece.vx = Math.cos(angle) * speed
    piece.vy = Math.sin(angle) * speed - rand(300, 700)
    if (kind !== 'ui') {
      piece.color = getComputedStyle(el).backgroundColor
      piece.size = Math.min(el.offsetWidth, el.offsetHeight)
    }
    el.style.willChange = 'transform'
    return piece
  }

  const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
  pieces = [
    ...all('.board .cell').map(el => make(el, 'cell')),
    ...all('.pad .digit, .pad .tools button').map(el => make(el, 'pad')),
    ...all('.toolbar > *, .room > *, .status').map(el => make(el, 'ui'))
  ]

  document.documentElement.classList.add('exploding')
  const appRect = app.getBoundingClientRect()
  app.style.transformOrigin = `${origin.x - appRect.left}px ${origin.y - appRect.top}px`
  vibrate([15, 160, 20, 120, 25, 90, 30, 60, 35, 40, 45, 25, 60, 15, 400])
  fireCanvas = makeFireCanvas()
  const hole = new Singularity(origin.x, origin.y)

  const start = performance.now()
  let last = start
  let elapsed = 0 // seconds since the burst
  let burst = false
  const step = (now: number) => {
    const t = now - start
    if (t < SHAKE) {
      // First every piece trembles, faster and wider, and the board starts to glow.
      const k = (t / SHAKE) ** 2
      for (const p of pieces) {
        const a = k * (p.color ? 1 : 0.4) * 5
        p.el.style.transform =
          `translate3d(${rand(-a, a)}px, ${rand(-a, a)}px, 0) rotate(${rand(-a, a)}deg) scale(${1 + k * 0.03})`
      }
      board.style.filter = `brightness(${1 + k * 0.3}) saturate(${1 + k * 0.3})`
      board.style.boxShadow = `0 0 ${k * 40}px ${k * 6}px rgb(255 120 30 / ${k * 0.6})`
      screen.style.transform = `translate(${rand(-2, 2) * k}px, ${rand(-2, 2) * k}px)`
      last = now
      frame = requestAnimationFrame(step)
      return
    }
    if (t < CHARGE) {
      const dt = Math.min((now - last) / 1000, 1 / 30)
      last = now
      if (!board.classList.contains('shattered')) {
        // The singularity opens: the board's lines melt away as the cells are torn out of them.
        board.classList.add('shattered')
        board.style.filter = ''
        board.style.boxShadow = ''
      }
      const k = (t - SHAKE) / PULL
      for (const p of pieces) pullIn(p, origin, k)
      // A low rumble that builds as everything falls in.
      const rumble = 2 + k ** 3 * 3
      screen.style.transform = `translate(${rand(-1, 1) * rumble}px, ${rand(-1, 1) * rumble}px)`
      if (fireCanvas) {
        fireCanvas.clearRect(0, 0, fireCanvas.canvas.width, fireCanvas.canvas.height)
        hole.draw(fireCanvas, k, dt)
      }
      frame = requestAnimationFrame(step)
      return
    }
    if (!burst) {
      burst = true
      const r = board.getBoundingClientRect()
      boom(board, origin)
      fire = new Fireball(origin.x, origin.y, r.width * 0.42)
      last = now
    }
    const dt = Math.min((now - last) / 1000, 1 / 30)
    last = now
    elapsed += dt
    // The screen kicks at the burst and settles.
    const kick = Math.max(0, 1 - elapsed / 0.45) ** 2 * 16
    screen.style.transform = kick ? `translate(${rand(-1, 1) * kick}px, ${rand(-1, 1) * kick}px)` : ''
    for (const p of pieces) {
      if (elapsed < p.delay) continue
      p.vy += GRAVITY * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vrot * dt
      p.flip += p.vflip * dt
      p.scale = Math.min(1, p.scale + dt * 3)
      p.el.style.transform =
        `translate3d(${p.x}px, ${p.y}px, 0) rotate(${p.rot}deg) scale(${p.scale}) perspective(400px) rotateX(${p.flip}deg)`
      // Pieces are burning debris: they shed fire that cools as the blast dies down.
      if (fire && p.color && elapsed < BURN && Math.random() < 0.2) {
        fire.emit(p.cx + p.x, p.cy + p.y, p.vx, p.vy, p.size, 0.95 * (1 - elapsed / BURN) ** 0.7)
      }
    }
    fire?.update(dt)
    if (fireCanvas) drawFire(fireCanvas, app, origin, elapsed)
    frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)

  timers.push(window.setTimeout(() => reassemble(app), CHARGE + FALL))
}

/**
 * Pull a piece into the singularity: it spirals in, slowly at first and then
 * faster, shrinking as it falls. `k` runs from 0 to 1 over the pull.
 */
function pullIn (p: Piece, origin: { x: number, y: number }, k: number) {
  const f = Math.min(1, Math.max(0, (k - p.pull) / (1 - p.pull)))
  const fall = f ** p.curve // how far in it has fallen
  const swirl = fall * p.swirl // radians around the centre
  const rx = p.cx - origin.x
  const ry = p.cy - origin.y
  const cos = Math.cos(swirl)
  const sin = Math.sin(swirl)
  const keep = 1 - fall
  // A sideways wobble that dies away as it reaches the centre.
  const wob = Math.sin(f * 9 + p.phase) * p.wobble * f * keep
  const len = Math.hypot(rx, ry) || 1
  p.x = origin.x + (rx * cos - ry * sin) * keep - p.cx + (-ry / len) * wob
  p.y = origin.y + (rx * sin + ry * cos) * keep - p.cy + (rx / len) * wob
  p.rot = (swirl * 180) / Math.PI + f * f * p.spin
  p.scale = 1 - fall * 0.9
  // Until it falls, a piece keeps trembling, harder as its turn comes.
  const strain = f > 0 ? 0 : (p.color ? 5 : 2) * (1 + k / Math.max(p.pull, 0.01))
  p.el.style.transform =
    `translate3d(${p.x + rand(-strain, strain)}px, ${p.y + rand(-strain, strain)}px, 0) rotate(${p.rot}deg) scale(${p.scale})`
}

/** A black point with a glowing accretion ring and sparks spiralling into it. */
class Singularity {
  private sparks: { r: number, a: number, speed: number }[] = []
  private x: number
  private y: number

  constructor (x: number, y: number) {
    this.x = x
    this.y = y
  }

  draw (ctx: CanvasRenderingContext2D, k: number, dt: number) {
    const { x, y } = this
    // It grows as it feeds, then crushes to a point just before the burst.
    const collapse = k > 0.9 ? 1 - (k - 0.9) / 0.1 : 1
    const core = (6 + 34 * Math.min(1, k * 1.4) ** 1.5) * collapse

    // Sparks drawn in from all around, faster as they get close.
    for (let i = 0; i < 4 * k + 1; i++) {
      this.sparks.push({ r: rand(120, 320), a: rand(0, Math.PI * 2), speed: rand(0.6, 1.2) })
    }
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    for (const s of this.sparks) {
      const a0 = s.a
      const r0 = s.r
      s.a += dt * s.speed * (2 + 260 / s.r)
      s.r -= dt * s.speed * (40 + 9000 / s.r)
      const r1 = Math.max(s.r, 0)
      ctx.globalAlpha = Math.min(1, (320 - r1) / 200) * 0.8
      ctx.strokeStyle = r1 < 60 ? '#ffe9b0' : '#ff9a3a'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(x + Math.cos(a0) * r0, y + Math.sin(a0) * r0)
      ctx.lineTo(x + Math.cos(s.a) * r1, y + Math.sin(s.a) * r1)
      ctx.stroke()
    }
    this.sparks = this.sparks.filter(s => s.r > core * 0.8)

    // The accretion ring's glow.
    const ring = core * 1.5
    const glow = ctx.createRadialGradient(x, y, core * 0.8, x, y, ring * 2.4)
    glow.addColorStop(0, `rgb(255 240 200 / ${0.9 * k})`)
    glow.addColorStop(0.25, `rgb(255 150 50 / ${0.55 * k})`)
    glow.addColorStop(1, 'rgb(255 80 20 / 0)')
    ctx.globalAlpha = 1
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(x, y, ring * 2.4, 0, Math.PI * 2)
    ctx.fill()

    // The black core on top.
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#000'
    ctx.beginPath()
    ctx.arc(x, y, core, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** A canvas behind the page for the fire. */
function makeFireCanvas (): CanvasRenderingContext2D | null {
  const canvas = document.createElement('canvas')
  canvas.className = 'trails'
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = window.innerWidth * dpr
  canvas.height = window.innerHeight * dpr
  document.body.append(canvas)
  effects.push(canvas)
  const ctx = canvas.getContext('2d')
  ctx?.scale(dpr, dpr)
  if (ctx) ctx.lineCap = 'round'
  return ctx
}

/** Redraw the fire for this frame, following the camera's zoom around the board's centre. */
function drawFire (ctx: CanvasRenderingContext2D, app: HTMLElement, origin: { x: number, y: number }, elapsed: number) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const zoom = app.getBoundingClientRect().width / (app.offsetWidth || 1)
  fire?.draw(ctx, origin.x, origin.y, zoom)
  // Every burning piece trails a flame that shortens and cools as the blast dies down.
  const heat = Math.max(0, 1 - elapsed / BURN) ** 0.8
  if (!heat) return
  const t = elapsed * 1000
  for (const p of pieces) {
    if (!p.color || elapsed < p.delay) continue
    p.path.push({ x: origin.x + (p.cx + p.x - origin.x) * zoom, y: origin.y + (p.cy + p.y - origin.y) * zoom, t })
    while (p.path.length > 2 && t - p.path[1].t > 150 * heat) p.path.shift()
    Fireball.drawFlame(ctx, p.path, p.size * zoom * 0.55 * heat, heat)
  }
}

/** The moment of the burst: a warm glow, a shockwave, and the camera starts pulling back. */
function boom (board: HTMLElement, origin: { x: number, y: number }) {
  const app = board.closest<HTMLElement>('.app')
  board.style.filter = ''
  board.style.boxShadow = ''
  board.classList.add('shattered')
  if (app) {
    app.style.transition = 'transform 1.8s cubic-bezier(0.2, 0.7, 0.2, 1)'
    app.style.transform = `scale(${ZOOM})`
  }

  // A warm glow rather than a white flash.
  const glow = document.createElement('div')
  glow.className = 'boom-glow'
  glow.style.setProperty('--x', `${origin.x}px`)
  glow.style.setProperty('--y', `${origin.y}px`)
  const ring = document.createElement('div')
  ring.className = 'boom-ring'
  ring.style.left = `${origin.x}px`
  ring.style.top = `${origin.y}px`
  document.body.append(glow, ring)
  effects.push(glow, ring)
  glow.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0 }], { duration: 1400, easing: 'ease-out', fill: 'forwards' })
  ring.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.1)', opacity: 0.6, borderWidth: '14px' },
      { transform: 'translate(-50%, -50%) scale(4)', opacity: 0, borderWidth: '2px' }
    ],
    { duration: 900, easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)', fill: 'forwards' }
  )
}


/** Zoom back in and drop every piece back into place, showing the solved puzzle. */
function reassemble (app: HTMLElement) {
  cancelAnimationFrame(frame)
  for (const el of effects) {
    // The glow and ring have already faded; only the fire canvas needs fading out.
    if (el instanceof HTMLCanvasElement) {
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished.then(() => el.remove(), () => el.remove())
    } else {
      el.remove()
    }
  }
  effects = []
  fireCanvas = null
  fire = null
  const screen = document.getElementById('app')
  if (screen) screen.style.transform = ''
  // The pad gives way to the "Solved!" panel, so its pieces stay gone.
  celebrating.value = true
  app.style.transition = 'transform 0.9s cubic-bezier(0.3, 0.8, 0.3, 1)'
  app.style.transform = ''
  const drop = -window.innerHeight * 1.3
  const rows = 1 + Math.max(0, ...pieces.map(p => Number(p.el.dataset.row) || 0))
  let last = 0
  for (const p of pieces) {
    if (!p.el.isConnected) continue
    // The bottom row lands first; big boards drop faster row to row.
    const row = p.el.classList.contains('cell') ? Number(p.el.dataset.row) || 0 : 0
    const delay = 250 + (rows - row) * (630 / rows) + rand(0, 160)
    last = Math.max(last, delay)
    p.el.style.transform = ''
    p.el.animate(
      [
        { transform: `translate3d(${rand(-80, 80)}px, ${drop}px, 0) rotate(${rand(-120, 120)}deg)` },
        { transform: 'none' }
      ],
      { duration: 650, delay, easing: 'cubic-bezier(0.3, 1.35, 0.5, 1)', fill: 'backwards' }
    )
  }
  timers.push(window.setTimeout(() => {
    document.querySelector('.board')?.classList.remove('shattered')
    for (const p of pieces) p.el.style.willChange = ''
    document.documentElement.classList.remove('exploding')
  }, last + 650))
}

/** Put the page back together, e.g. when a new game starts. */
export function restore () {
  stop()
  celebrating.value = false
  const app = document.querySelector<HTMLElement>('.app')
  for (const p of pieces) {
    p.el.style.transform = ''
    p.el.style.willChange = ''
  }
  pieces = []
  document.querySelector('.board')?.classList.remove('shattered')
  document.documentElement.classList.remove('exploding')
  if (app && app.style.transform) {
    app.style.transition = ''
    app.style.transform = ''
    app.animate([{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 350, easing: 'ease-out' })
  }
}

function stop () {
  cancelAnimationFrame(frame)
  timers.forEach(clearTimeout)
  timers = []
  effects.forEach(el => el.remove())
  effects = []
  fireCanvas = null
  fire = null
  vibrate([0])
  const screen = document.getElementById('app')
  if (screen) screen.style.transform = ''
  const board = document.querySelector<HTMLElement>('.board')
  if (board) {
    board.style.filter = ''
    board.style.boxShadow = ''
  }
}
