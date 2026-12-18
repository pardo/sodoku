/**
 * A fiery explosion modelled on frame-by-frame reference footage:
 *  - a lumpy fireball built from many small overlapping puffs, which expands hard
 *    for about a quarter of a second and then stalls;
 *  - puffs cool from white-hot through yellow and orange to dark red smoke, the
 *    edges first and the core last, so it breaks up from the outside in;
 *  - a spray of tiny embers that fly further and outlive the fire.
 * Positions are in page pixels before the camera zoom; `draw` projects them.
 */

// Cold to hot. Index 0 is smoke, drawn normally; the rest glow additively.
const PALETTE = ['#3a1a12', '#6e1a08', '#b83008', '#f2620e', '#ffa020', '#ffd458', '#fff3c4']
const SPRITE = 48

interface Puff {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  grow: number
  age: number
  life: number
  /** 1 is white-hot, 0 is cold smoke. */
  heat: number
  heat0: number
  flicker: number
}

interface Ember {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
}

const rand = (min: number, max: number) => min + Math.random() * (max - min)

let sprites: HTMLCanvasElement[] | null = null

/** One soft blob per palette colour, drawn once and reused. */
function getSprites (): HTMLCanvasElement[] {
  if (sprites) return sprites
  sprites = PALETTE.map(color => {
    const c = document.createElement('canvas')
    c.width = c.height = SPRITE
    const g = c.getContext('2d')
    if (g) {
      const h = SPRITE / 2
      const grad = g.createRadialGradient(h, h, 0, h, h, h)
      grad.addColorStop(0, color)
      grad.addColorStop(0.35, color + 'd0')
      grad.addColorStop(0.7, color + '40')
      grad.addColorStop(1, color + '00')
      g.fillStyle = grad
      g.fillRect(0, 0, SPRITE, SPRITE)
    }
    return c
  })
  return sprites
}

export class Fireball {
  private puffs: Puff[] = []
  private embers: Ember[] = []

  /**
   * @param x  centre of the blast
   * @param y  centre of the blast
   * @param size  the blast's radius at its widest, in page pixels
   */
  constructor (x: number, y: number, size: number) {
    // The fireball: a dense cluster thrown outward. Puffs near the middle start
    // hotter and live longer, so the core burns on while the edges turn to smoke.
    for (let i = 0; i < 150; i++) {
      const a = rand(0, Math.PI * 2)
      const reach = Math.sqrt(Math.random()) // 0 at the core, 1 at the edge
      // With drag k, a puff travels v/k before it stalls.
      const v = reach * size * 4.2 * rand(0.75, 1.15)
      const core = 1 - reach
      this.puffs.push({
        x: x + rand(-6, 6),
        y: y + rand(-6, 6),
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.85,
        r: size * rand(0.1, 0.2),
        grow: size * rand(0.15, 0.35),
        age: 0,
        life: 0.55 + core * 0.6 + rand(0, 0.25),
        heat: 0.75 + core * 0.25,
        heat0: 0.75 + core * 0.25,
        flicker: rand(0, Math.PI * 2)
      })
    }
    // Embers: tiny, fast, and they keep going after the fire dies.
    for (let i = 0; i < 140; i++) {
      const a = rand(0, Math.PI * 2)
      const v = size * rand(1.2, 5.5)
      this.embers.push({
        x: x + rand(-size * 0.2, size * 0.2),
        y: y + rand(-size * 0.2, size * 0.2),
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - size * 0.8,
        age: 0,
        life: rand(0.6, 1.5),
        size: rand(1.2, 3)
      })
    }
  }

  /** Shed a small burning puff from a flying piece; `heat` fades as the blast cools. */
  emit (x: number, y: number, vx: number, vy: number, size: number, heat: number) {
    this.puffs.push({
      x: x + rand(-size, size) * 0.3,
      y: y + rand(-size, size) * 0.3,
      vx: vx * 0.05 + rand(-20, 20),
      vy: vy * 0.05 + rand(-20, 20),
      r: size * rand(0.3, 0.5),
      grow: size * rand(0.5, 0.9),
      age: 0,
      life: rand(0.4, 0.7),
      heat,
      heat0: heat,
      flicker: rand(0, Math.PI * 2)
    })
    if (Math.random() < 0.3) {
      this.embers.push({ x, y, vx: vx * 0.3 + rand(-60, 60), vy: vy * 0.3 + rand(-60, 60), age: 0, life: rand(0.3, 0.7), size: rand(1, 2.2) })
    }
  }

  update (dt: number) {
    const drag = Math.exp(-4.2 * dt)
    for (const p of this.puffs) {
      p.age += dt
      p.vx *= drag
      p.vy *= drag
      p.vy -= 40 * dt // a little lift from the heat
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.r += p.grow * dt
      p.grow *= Math.exp(-1.5 * dt)
      // Cools along a curve: stays bright for a moment, then drops off.
      p.heat = p.heat0 * (1 - (p.age / p.life) ** 1.6)
    }
    this.puffs = this.puffs.filter(p => p.age < p.life)

    const emberDrag = Math.exp(-1.8 * dt)
    for (const e of this.embers) {
      e.age += dt
      e.vx *= emberDrag
      e.vy = e.vy * emberDrag + 220 * dt // embers arc down
      e.x += e.vx * dt
      e.y += e.vy * dt
    }
    this.embers = this.embers.filter(e => e.age < e.life)
  }

  /**
   * A burning piece's flame: a glow around it and a tail along its recent path
   * (newest point last), tapering from white-hot at the piece to orange.
   */
  static drawFlame (ctx: CanvasRenderingContext2D, path: { x: number, y: number }[], width: number, heat: number) {
    if (path.length < 2 || heat <= 0) return
    const sp = getSprites()
    ctx.globalCompositeOperation = 'lighter'
    const head = path[path.length - 1]
    const g = width * 1.6
    ctx.globalAlpha = 0.45 * heat
    ctx.drawImage(sp[4], head.x - g, head.y - g, g * 2, g * 2)
    const n = path.length - 1
    const layers: [string, number, number][] = [[PALETTE[3], 1, 0.35], [PALETTE[4], 0.55, 0.5], [PALETTE[6], 0.2, 0.75]]
    for (const [color, w, alpha] of layers) {
      ctx.strokeStyle = color
      for (let i = 1; i <= n; i++) {
        const k = i / n // 1 at the piece, towards 0 at the tail
        ctx.globalAlpha = alpha * k * heat
        ctx.lineWidth = width * w * k
        ctx.beginPath()
        ctx.moveTo(path[i - 1].x, path[i - 1].y)
        ctx.lineTo(path[i].x, path[i].y)
        ctx.stroke()
      }
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }

  /** Draw around the camera's zoom origin (ox, oy). */
  draw (ctx: CanvasRenderingContext2D, ox: number, oy: number, zoom: number) {
    const sp = getSprites()
    const top = PALETTE.length - 1
    const px = (x: number) => ox + (x - ox) * zoom
    const py = (y: number) => oy + (y - oy) * zoom

    // Smoke underneath.
    ctx.globalCompositeOperation = 'source-over'
    for (const p of this.puffs) {
      if (p.heat > 0.3) continue
      const fade = 1 - p.age / p.life
      ctx.globalAlpha = 0.5 * fade
      const r = p.r * zoom * 1.15
      ctx.drawImage(sp[0], px(p.x) - r, py(p.y) - r, r * 2, r * 2)
    }

    // Fire on top; overlapping puffs add up to a white-hot core.
    ctx.globalCompositeOperation = 'lighter'
    for (const p of this.puffs) {
      if (p.heat <= 0.12) continue
      const index = Math.max(1, Math.min(top, Math.round(p.heat * top)))
      const flicker = 0.8 + 0.2 * Math.sin(p.age * 30 + p.flicker)
      ctx.globalAlpha = Math.min(1, p.heat * 1.1) * 0.32 * flicker * Math.min(1, p.age * 30)
      const r = p.r * zoom
      ctx.drawImage(sp[index], px(p.x) - r, py(p.y) - r, r * 2, r * 2)
    }

    // Embers, flickering as they fade.
    for (const e of this.embers) {
      const k = 1 - e.age / e.life
      ctx.globalAlpha = k * (0.6 + 0.4 * Math.random())
      ctx.fillStyle = k > 0.6 ? PALETTE[5] : k > 0.3 ? PALETTE[4] : PALETTE[3]
      const s = e.size * Math.max(zoom, 0.6)
      ctx.fillRect(px(e.x) - s / 2, py(e.y) - s / 2, s, s)
    }

    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }
}
