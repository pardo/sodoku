import { watch } from 'vue'
import { THEMES, themeId, type Theme } from './themes'
import { reducedMotion } from './flight'

/**
 * A slow, faint background for each theme, drawn on a canvas behind the page.
 * It is kept subtle so it never competes with the puzzle, runs at a capped frame
 * rate, pauses when the tab is hidden and is off for reduced motion.
 */

type Kind = 'embers' | 'stars' | 'grid' | 'petals' | 'scanlines' | 'code' | 'bubbles' | 'fireflies'
  | 'snow' | 'steam' | 'sand' | 'dust' | 'clouds' | 'sparkles' | 'rain' | 'none'

const KINDS: Record<string, Kind> = {
  crimson: 'embers',
  midnight: 'stars',
  forest: 'fireflies',
  ocean: 'bubbles',
  nightshade: 'stars',
  sunset: 'embers',
  amber: 'scanlines',
  phosphor: 'code',
  espresso: 'steam',
  slate: 'rain',
  synthwave: 'grid',
  fjord: 'snow',
  ember: 'embers',
  contrast: 'none',
  paper: 'dust',
  mint: 'bubbles',
  sakura: 'petals',
  sky: 'clouds',
  lavender: 'sparkles',
  desert: 'sand'
}

interface P {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  phase: number
  speed: number
  life: number
}

const FPS = 30
const rand = (min: number, max: number) => min + Math.random() * (max - min)

let canvas: HTMLCanvasElement | null = null
let frame = 0
let stopCurrent: (() => void) | null = null

function setup (): CanvasRenderingContext2D | null {
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.className = 'ambient'
    canvas.setAttribute('aria-hidden', 'true')
    document.body.prepend(canvas)
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = window.innerWidth * dpr
  canvas.height = window.innerHeight * dpr
  const ctx = canvas.getContext('2d')
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}

function start (id: string) {
  stopCurrent?.()
  document.documentElement.classList.remove('ambient-scanlines')
  const theme = THEMES[id] ?? THEMES.crimson
  const kind = reducedMotion() ? 'none' : (KINDS[id] ?? 'none')
  if (kind === 'scanlines' || kind === 'code') document.documentElement.classList.add('ambient-scanlines')
  if (kind === 'none' || kind === 'scanlines') {
    if (canvas) canvas.style.display = 'none'
    return
  }
  let ctx = setup()
  if (!ctx || !canvas) return
  canvas.style.display = ''

  let w = window.innerWidth
  let h = window.innerHeight
  const area = (w * h) / (390 * 844) // relative to a phone screen
  const scene = SCENES[kind](theme)
  const count = Math.round(scene.count * Math.min(2, Math.max(0.6, area)))
  const ps: P[] = Array.from({ length: count }, () => scene.spawn(w, h, true))

  let last = performance.now()
  let time = 0
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop)
    if (now - last < 1000 / FPS - 2) return
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    time += dt
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    scene.background?.(ctx, w, h, time)
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.life -= dt
      if (scene.step?.(p, dt, time) === false || p.life <= 0 || p.y < -60 || p.y > h + 60 || p.x < -80 || p.x > w + 80) {
        ps[i] = scene.spawn(w, h, false)
        continue
      }
      scene.draw(ctx, p, time)
    }
    ctx.globalAlpha = 1
  }
  frame = requestAnimationFrame(loop)

  const onResize = () => {
    ctx = setup()
    w = window.innerWidth
    h = window.innerHeight
  }
  const onVisibility = () => {
    cancelAnimationFrame(frame)
    if (!document.hidden) {
      last = performance.now()
      frame = requestAnimationFrame(loop)
    }
  }
  window.addEventListener('resize', onResize)
  document.addEventListener('visibilitychange', onVisibility)
  stopCurrent = () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('resize', onResize)
    document.removeEventListener('visibilitychange', onVisibility)
    stopCurrent = null
  }
}

interface Scene {
  count: number
  spawn: (w: number, h: number, initial: boolean) => P
  step?: (p: P, dt: number, t: number) => boolean | void
  draw: (ctx: CanvasRenderingContext2D, p: P, t: number) => void
  background?: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void
}

const particle = (o: Partial<P>): P => ({ x: 0, y: 0, vx: 0, vy: 0, size: 1, phase: rand(0, Math.PI * 2), speed: 1, life: Infinity, ...o })

const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

const glow = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) => {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'transparent')
  ctx.globalAlpha = alpha
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

const stars = (color: string): Scene => {
  let shooting: { x: number, y: number, age: number } | null = null
  let next = rand(4, 9)
  return {
    count: 70,
    spawn: (w, h) => particle({ x: rand(0, w), y: rand(0, h), size: rand(0.4, 1.5), speed: rand(0.5, 2) }),
    draw: (ctx, p, t) => {
      ctx.globalAlpha = 0.15 + 0.4 * (0.5 + 0.5 * Math.sin(t * p.speed + p.phase))
      ctx.fillStyle = color
      dot(ctx, p.x, p.y, p.size)
    },
    background: (ctx, w, h, t) => {
      // Now and then a shooting star.
      if (!shooting && t > next) {
        shooting = { x: rand(w * 0.2, w), y: rand(0, h * 0.4), age: 0 }
        next = t + rand(6, 14)
      }
      if (!shooting) return
      shooting.age += 1 / FPS
      const k = shooting.age / 0.8
      if (k >= 1) { shooting = null; return }
      const x = shooting.x - k * 260
      const y = shooting.y + k * 110
      const grad = ctx.createLinearGradient(x, y, x + 80, y - 34)
      grad.addColorStop(0, color)
      grad.addColorStop(1, 'transparent')
      ctx.globalAlpha = 0.6 * (1 - k)
      ctx.strokeStyle = grad
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + 80, y - 34)
      ctx.stroke()
    }
  }
}

const SCENES: Record<Exclude<Kind, 'none' | 'scanlines'>, (t: Theme) => Scene> = {
  embers: () => ({
    count: 30,
    spawn: (w, h, initial) => particle({ x: rand(0, w), y: initial ? rand(0, h) : h + 10, vx: rand(-6, 6), vy: -rand(12, 35), size: rand(0.8, 2.2), speed: rand(1, 3) }),
    step: (p, dt, t) => { p.vx += Math.sin(t * p.speed + p.phase) * 8 * dt },
    draw: (ctx, p, t) => {
      const flicker = 0.5 + 0.5 * Math.sin(t * 6 * p.speed + p.phase)
      glow(ctx, p.x, p.y, p.size * 4, '#ff9a3a', 0.25 + 0.25 * flicker)
      ctx.globalAlpha = 0.35 + 0.35 * flicker
      ctx.fillStyle = '#ffd38a'
      dot(ctx, p.x, p.y, p.size * 0.6)
    }
  }),
  stars: t => stars(t.text),
  grid: t => {
    const sky = stars(t.text)
    return {
      ...sky,
      count: 45,
      background: (ctx, w, h, time) => {
        sky.background?.(ctx, w, h, time)
        // A neon floor running towards the horizon.
        const horizon = h * 0.68
        ctx.strokeStyle = t.select
        ctx.lineWidth = 1
        for (let i = 0; i < 12; i++) {
          const k = ((i + (time * 0.35) % 1) / 12) ** 2
          ctx.globalAlpha = 0.05 + k * 0.18
          const y = horizon + k * (h - horizon)
          ctx.beginPath()
          ctx.moveTo(0, y)
          ctx.lineTo(w, y)
          ctx.stroke()
        }
        for (let i = -10; i <= 10; i++) {
          ctx.globalAlpha = 0.12
          ctx.beginPath()
          ctx.moveTo(w / 2 + i * 12, horizon)
          ctx.lineTo(w / 2 + i * w * 0.18, h)
          ctx.stroke()
        }
        const g = ctx.createLinearGradient(0, horizon - 40, 0, horizon + 10)
        g.addColorStop(0, 'transparent')
        g.addColorStop(1, t.select)
        ctx.globalAlpha = 0.12
        ctx.fillStyle = g
        ctx.fillRect(0, horizon - 40, w, 50)
      }
    }
  },
  petals: () => ({
    count: 18,
    spawn: (w, h, initial) => particle({ x: rand(-20, w), y: initial ? rand(0, h) : -20, vx: rand(5, 20), vy: rand(18, 40), size: rand(4, 7), speed: rand(0.8, 2) }),
    step: (p, dt, t) => { p.vx += Math.sin(t * p.speed + p.phase) * 10 * dt },
    draw: (ctx, p, t) => {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(t * p.speed + p.phase)
      ctx.scale(1, 0.55 + 0.45 * Math.sin(t * p.speed * 2 + p.phase))
      ctx.globalAlpha = 0.45
      ctx.fillStyle = '#f5a3c0'
      ctx.beginPath()
      ctx.ellipse(0, 0, p.size, p.size * 0.6, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }),
  code: t => ({
    count: 16,
    spawn: (w, h, initial) => particle({ x: Math.floor(rand(0, w / 18)) * 18 + 9, y: initial ? rand(-h, h) : rand(-200, -20), vy: rand(35, 90), size: 14 }),
    draw: (ctx, p) => {
      ctx.font = `${p.size}px ui-monospace, monospace`
      ctx.textAlign = 'center'
      ctx.fillStyle = t.text
      for (let i = 0; i < 8; i++) {
        ctx.globalAlpha = (i ? 0.12 : 0.35) * (1 - i / 8)
        const digit = 1 + Math.floor(Math.abs(Math.sin(Math.floor(p.y / 16) * 7.3 + i * 3.1 + p.phase) * 9) % 9)
        ctx.fillText(String(digit), p.x, p.y - i * 16)
      }
    }
  }),
  bubbles: t => ({
    count: 22,
    spawn: (w, h, initial) => particle({ x: rand(0, w), y: initial ? rand(0, h) : h + 10, vy: -rand(14, 34), size: rand(2, 7), speed: rand(1, 2.5) }),
    step: (p, _dt, time) => { p.vx = Math.sin(time * p.speed + p.phase) * 10 },
    draw: (ctx, p) => {
      ctx.globalAlpha = 0.25
      ctx.strokeStyle = t.text
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 0.35
      ctx.fillStyle = t.text
      dot(ctx, p.x - p.size * 0.35, p.y - p.size * 0.35, p.size * 0.18)
    }
  }),
  fireflies: () => ({
    count: 16,
    spawn: (w, h) => particle({ x: rand(0, w), y: rand(0, h), vx: rand(-10, 10), vy: rand(-10, 10), speed: rand(0.6, 1.6), life: rand(8, 16) }),
    step: (p, dt) => {
      p.vx = Math.max(-18, Math.min(18, p.vx + rand(-30, 30) * dt))
      p.vy = Math.max(-18, Math.min(18, p.vy + rand(-30, 30) * dt))
    },
    draw: (ctx, p, t) => {
      const pulse = Math.max(0, Math.sin(t * p.speed * 2 + p.phase))
      glow(ctx, p.x, p.y, 10, '#e4ff8a', 0.35 * pulse)
      ctx.globalAlpha = 0.2 + 0.6 * pulse
      ctx.fillStyle = '#f4ffc0'
      dot(ctx, p.x, p.y, 1.3)
    }
  }),
  snow: () => ({
    count: 45,
    spawn: (w, h, initial) => particle({ x: rand(0, w), y: initial ? rand(0, h) : -10, vy: rand(14, 38), size: rand(0.8, 2.6), speed: rand(0.5, 1.5) }),
    step: (p, _dt, t) => { p.vx = Math.sin(t * p.speed + p.phase) * 12 },
    draw: (ctx, p) => {
      ctx.globalAlpha = 0.25 + p.size * 0.12
      ctx.fillStyle = '#fff'
      dot(ctx, p.x, p.y, p.size)
    }
  }),
  steam: t => ({
    count: 7,
    spawn: (w, h, initial) => particle({ x: rand(w * 0.1, w * 0.9), y: initial ? rand(h * 0.3, h) : h + 30, vy: -rand(12, 22), size: rand(30, 50), life: rand(10, 18), speed: rand(0.3, 0.7) }),
    step: (p, dt, time) => { p.size += dt * 4; p.vx = Math.sin(time * p.speed + p.phase) * 8 },
    draw: (ctx, p) => glow(ctx, p.x, p.y, p.size, t.text, 0.05)
  }),
  sand: t => ({
    count: 45,
    spawn: (w, h, initial) => particle({ x: initial ? rand(0, w) : -10, y: rand(0, h), vx: rand(25, 70), vy: rand(-4, 6), size: rand(0.6, 1.6), speed: rand(1, 3) }),
    step: (p, dt, time) => { p.vy += Math.sin(time * p.speed + p.phase) * 10 * dt },
    draw: (ctx, p) => {
      ctx.globalAlpha = 0.3
      ctx.fillStyle = t.border
      dot(ctx, p.x, p.y, p.size)
    }
  }),
  dust: t => ({
    count: 26,
    spawn: (w, h) => particle({ x: rand(0, w), y: rand(0, h), vx: rand(-4, 4), vy: rand(-4, 3), size: rand(0.6, 1.8), speed: rand(0.3, 1), life: rand(8, 20) }),
    draw: (ctx, p, time) => {
      ctx.globalAlpha = 0.12 + 0.1 * Math.sin(time * p.speed + p.phase)
      ctx.fillStyle = t.text
      dot(ctx, p.x, p.y, p.size)
    }
  }),
  clouds: () => ({
    count: 6,
    spawn: (w, h, initial) => particle({ x: initial ? rand(0, w) : -140, y: rand(0, h), vx: rand(4, 10), size: rand(70, 140) }),
    draw: (ctx, p) => {
      glow(ctx, p.x, p.y, p.size, '#ffffff', 0.45)
      glow(ctx, p.x + p.size * 0.5, p.y + p.size * 0.1, p.size * 0.7, '#ffffff', 0.35)
    }
  }),
  sparkles: t => ({
    count: 22,
    spawn: (w, h) => particle({ x: rand(0, w), y: rand(0, h), size: rand(2, 5), speed: rand(0.8, 2), life: rand(4, 9) }),
    draw: (ctx, p, time) => {
      const k = Math.max(0, Math.sin(time * p.speed + p.phase)) ** 3
      if (k < 0.02) return
      const s = p.size * k
      ctx.globalAlpha = 0.5 * k
      ctx.strokeStyle = t.entered
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(p.x - s, p.y)
      ctx.lineTo(p.x + s, p.y)
      ctx.moveTo(p.x, p.y - s)
      ctx.lineTo(p.x, p.y + s)
      ctx.stroke()
    }
  }),
  rain: t => ({
    count: 40,
    spawn: (w, h, initial) => particle({ x: rand(-50, w), y: initial ? rand(0, h) : -20, vx: 40, vy: rand(320, 480), size: rand(8, 16) }),
    draw: (ctx, p) => {
      ctx.globalAlpha = 0.12
      ctx.strokeStyle = t.text
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(p.x - p.size * 0.08, p.y - p.size)
      ctx.stroke()
    }
  })
}

watch(themeId, id => start(id), { immediate: true })
