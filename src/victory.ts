import { ref } from 'vue'

/** The "Solved!" card is showing. */
export const celebrating = ref(false)

const GRAVITY = 2400 // px/s², in the page's own (unzoomed) pixels
const ZOOM = 0.5
const CHARGE = 1300 // ms of shaking before the burst
const FALL = 2000 // ms of falling before the puzzle reassembles
const TRAIL_MS = 100 // how far back a streak reaches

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
  /** How hard it trembles before the burst. */
  shake: number
  /** Trail colour (none for text), size, starting centre and recent on-screen centres. */
  color: string | null
  size: number
  cx: number
  cy: number
  trail: { x: number, y: number, t: number }[]
}

let frame = 0
let timers: number[] = []
let pieces: Piece[] = []
let effects: HTMLElement[] = []
let trails: CanvasRenderingContext2D | null = null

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
    const piece: Piece = { el, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vrot: rand(-900, 900), flip: 0, vflip: rand(-600, 600), delay: 0, shake: 1, color: null, size: 0, cx: c.x, cy: c.y, trail: [] }
    if (kind === 'cell') {
      // Burst outward, harder near the edge, with a big upward kick.
      const speed = rand(450, 950) + dist * 3
      piece.vx = (dx / dist) * speed + rand(-200, 200)
      piece.vy = (dy / dist) * speed - rand(700, 1300)
    } else if (kind === 'pad') {
      piece.vx = (dx / dist) * rand(300, 700)
      piece.vy = -rand(500, 900)
      piece.delay = rand(0.03, 0.12)
      piece.shake = 0.5
    } else {
      // The rest of the page is knocked loose a moment later.
      piece.vx = rand(-300, 300)
      piece.vy = -rand(300, 700)
      piece.vrot = rand(-500, 500)
      piece.delay = rand(0.08, 0.3)
      piece.shake = 0.35
    }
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
  vibrate([20, 140, 25, 110, 30, 80, 35, 50, 40, 30, 50, 20, 350])

  const start = performance.now()
  let last = start
  let elapsed = 0 // seconds since the burst
  let burst = false
  const step = (now: number) => {
    const t = now - start
    if (t < CHARGE) {
      // Charging: every piece trembles, faster and wider as the burst nears.
      const k = (t / CHARGE) ** 2.2
      for (const p of pieces) {
        const a = k * p.shake
        p.el.style.transform =
          `translate3d(${rand(-7, 7) * a}px, ${rand(-7, 7) * a}px, 0) rotate(${rand(-8, 8) * a}deg) scale(${1 + a * 0.05})`
      }
      board.style.filter = `brightness(${1 + k * 0.9}) saturate(${1 + k * 0.6})`
      board.style.boxShadow = `0 0 ${k * 60}px ${k * 12}px var(--entered)`
      screen.style.transform = `translate(${rand(-4, 4) * k}px, ${rand(-4, 4) * k}px)`
      last = now
      frame = requestAnimationFrame(step)
      return
    }
    if (!burst) {
      burst = true
      boom(board, origin)
      trails = makeTrails()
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
      p.el.style.transform =
        `translate3d(${p.x}px, ${p.y}px, 0) rotate(${p.rot}deg) perspective(400px) rotateX(${p.flip}deg)`
    }
    if (trails) drawTrails(trails, app, origin, elapsed)
    frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)

  timers.push(window.setTimeout(() => reassemble(app), CHARGE + FALL))
}

/** A canvas behind the page for the pieces' trails. */
function makeTrails (): CanvasRenderingContext2D | null {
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

/** Draw each flying piece's recent path as a streak that tapers away behind it. */
function drawTrails (ctx: CanvasRenderingContext2D, app: HTMLElement, origin: { x: number, y: number }, elapsed: number) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  // The camera zooms around the board's centre; work out where pieces are on screen from that.
  const zoom = app.getBoundingClientRect().width / (app.offsetWidth || 1)
  const hot = getComputedStyle(document.documentElement).getPropertyValue('--entered').trim() || '#fff'
  // The streaks shorten and thin as the blast loses energy.
  const energy = Math.max(0.3, 1 - elapsed / 1.8)
  const keep = TRAIL_MS * energy
  const t = elapsed * 1000
  for (const p of pieces) {
    if (!p.color || elapsed < p.delay) continue
    p.trail.push({
      x: origin.x + (p.cx + p.x - origin.x) * zoom,
      y: origin.y + (p.cy + p.y - origin.y) * zoom,
      t
    })
    while (p.trail.length > 2 && t - p.trail[1].t > keep) p.trail.shift()
    const n = p.trail.length - 1
    const width = p.size * zoom * 0.3 * energy
    for (let i = 1; i <= n; i++) {
      const k = i / n // 1 at the piece, towards 0 at the tail
      const a = p.trail[i - 1]
      const b = p.trail[i]
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.globalAlpha = 0.35 * k
      ctx.strokeStyle = p.color
      ctx.lineWidth = width * k
      ctx.stroke()
      ctx.globalAlpha = 0.6 * k
      ctx.strokeStyle = hot
      ctx.lineWidth = width * 0.3 * k
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1
}

/** The moment of the burst: flash, shockwave, and the camera starts pulling back. */
function boom (board: HTMLElement, origin: { x: number, y: number }) {
  const app = board.closest<HTMLElement>('.app')
  board.style.filter = ''
  board.style.boxShadow = ''
  board.classList.add('shattered')
  if (app) {
    app.style.transition = 'transform 1.8s cubic-bezier(0.2, 0.7, 0.2, 1)'
    app.style.transform = `scale(${ZOOM})`
  }

  const flash = document.createElement('div')
  flash.className = 'boom-flash'
  const ring = document.createElement('div')
  ring.className = 'boom-ring'
  ring.style.left = `${origin.x}px`
  ring.style.top = `${origin.y}px`
  document.body.append(flash, ring)
  effects.push(flash, ring)
  flash.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 450, easing: 'ease-out', fill: 'forwards' })
  ring.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.1)', opacity: 1, borderWidth: '24px' },
      { transform: 'translate(-50%, -50%) scale(5)', opacity: 0, borderWidth: '2px' }
    ],
    { duration: 700, easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)', fill: 'forwards' }
  )
}

function vibrate (pattern: number[]) {
  try { navigator.vibrate?.(pattern) } catch { /* not supported */ }
}

/** Zoom back in and drop every piece back into place, showing the solved puzzle. */
function reassemble (app: HTMLElement) {
  cancelAnimationFrame(frame)
  for (const el of effects) {
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished.then(() => el.remove(), () => el.remove())
  }
  effects = []
  trails = null
  const screen = document.getElementById('app')
  if (screen) screen.style.transform = ''
  // The pad gives way to the "Solved!" panel, so its pieces stay gone.
  celebrating.value = true
  app.style.transition = 'transform 0.9s cubic-bezier(0.3, 0.8, 0.3, 1)'
  app.style.transform = ''
  const drop = -window.innerHeight * 1.3
  let last = 0
  for (const p of pieces) {
    if (!p.el.isConnected) continue
    const row = p.el.classList.contains('cell') ? (Number(/Row (\d)/.exec(p.el.getAttribute('aria-label') ?? '')?.[1]) || 0) : 0
    const delay = 250 + (9 - row) * 70 + rand(0, 160)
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
  trails = null
  vibrate([0])
  const screen = document.getElementById('app')
  if (screen) screen.style.transform = ''
  const board = document.querySelector<HTMLElement>('.board')
  if (board) {
    board.style.filter = ''
    board.style.boxShadow = ''
  }
}
