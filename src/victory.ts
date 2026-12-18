import { ref } from 'vue'

/** The "Solved!" card is showing. */
export const celebrating = ref(false)

const GRAVITY = 2400 // px/s², in the page's own (unzoomed) pixels
const ZOOM = 0.5
const FALL = 2200 // ms of falling before the puzzle reassembles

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
}

let frame = 0
let timers: number[] = []
let pieces: Piece[] = []

const rand = (min: number, max: number) => min + Math.random() * (max - min)
const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })

/** Blow the board apart, zoom the camera out and let every piece fall. */
export function explode () {
  stop()
  const app = document.querySelector<HTMLElement>('.app')
  const board = document.querySelector<HTMLElement>('.board')
  if (!app || !board) return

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
    const piece: Piece = { el, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vrot: rand(-600, 600), flip: 0, vflip: rand(-400, 400), delay: 0 }
    if (kind === 'cell') {
      // Burst outward, harder near the edge, with an upward kick.
      const speed = rand(250, 650) + dist * 2
      piece.vx = (dx / dist) * speed + rand(-120, 120)
      piece.vy = (dy / dist) * speed - rand(450, 900)
    } else if (kind === 'pad') {
      piece.vx = (dx / dist) * rand(150, 400)
      piece.vy = -rand(200, 500)
      piece.delay = rand(0.05, 0.2)
    } else {
      // The rest of the page loses its footing a moment later and topples.
      piece.vx = rand(-120, 120)
      piece.vy = -rand(0, 250)
      piece.vrot = rand(-200, 200)
      piece.delay = rand(0.25, 0.6)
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

  // A quick flash and swell, then the burst.
  board.animate(
    [{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.05)', filter: 'brightness(1.8)' }],
    { duration: 160, easing: 'ease-in' }
  )
  timers.push(window.setTimeout(() => {
    board.classList.add('shattered')
    app.style.transition = 'transform 1.8s cubic-bezier(0.2, 0.7, 0.2, 1)'
    app.style.transform = `scale(${ZOOM})`
    let last = performance.now()
    let elapsed = 0
    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30)
      last = now
      elapsed += dt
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
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }, 160))

  timers.push(window.setTimeout(() => reassemble(app), FALL))
}

/** Zoom back in and drop every piece back into place, showing the solved puzzle. */
function reassemble (app: HTMLElement) {
  cancelAnimationFrame(frame)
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
}
