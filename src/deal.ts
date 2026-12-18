import { nextTick } from 'vue'
import { reducedMotion } from './flight'

/**
 * A new puzzle is dealt onto the board like cards:
 *  - the empty cells ripple out from the centre;
 *  - the given digits are dealt from a deck above the board in a loose diagonal
 *    wave. Each card flies face down, spinning, flips over to show its number
 *    just before it lands, and settles with a small bounce;
 *  - the number pad buttons pop in as the deal finishes.
 */

const CARD = 640 // ms each card is in the air
const STAGGER = 30 // ms between cards

let running: Animation[] = []

const rand = (min: number, max: number) => min + Math.random() * (max - min)

/** Waits until the board is on screen (on first load it renders a moment later). */
async function board (): Promise<HTMLElement | null> {
  await nextTick()
  for (let i = 0; i < 120; i++) {
    const el = document.querySelector<HTMLElement>('.board')
    if (el?.querySelector('.cell') && !document.documentElement.classList.contains('exploding')) return el
    await new Promise(resolve => requestAnimationFrame(resolve))
  }
  return null
}

export async function deal () {
  if (reducedMotion()) return
  const el = await board()
  if (!el) return
  running.forEach(a => a.cancel())
  running = []
  const play = (target: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    running.push(target.animate(keyframes, { fill: 'backwards', ...options }))
  }

  const b = el.getBoundingClientRect()
  const centre = { x: b.left + b.width / 2, y: b.top + b.height / 2 }
  const deck = { x: centre.x, y: b.top - b.height * 0.25 }
  const cells = [...el.querySelectorAll<HTMLElement>('.cell')].map(cell => {
    const r = cell.getBoundingClientRect()
    return { cell, x: r.left + r.width / 2, y: r.top + r.height / 2, row: Number(cell.dataset.row), col: Number(cell.dataset.col) }
  })

  // The empty cells ripple out from the middle.
  for (const c of cells) {
    if (c.cell.classList.contains('given')) continue
    const d = Math.hypot(c.x - centre.x, c.y - centre.y) / b.width
    play(c.cell, [
      { transform: 'scale(0.4)', opacity: 0 },
      { transform: 'scale(1.06)', opacity: 1, offset: 0.7 },
      { transform: 'scale(1)', opacity: 1 }
    ], { duration: 420, delay: d * 380 + rand(0, 60), easing: 'ease-out' })
  }

  // The givens are dealt in a loose diagonal wave from the top left.
  const givens = cells.filter(c => c.cell.classList.contains('given'))
    .map(c => ({ ...c, order: c.row + c.col + rand(0, 3) }))
    .sort((p, q) => p.order - q.order)
  let end = 0
  // Big boards deal faster, so the whole deal still takes about two seconds.
  const stagger = Math.min(STAGGER, 1800 / Math.max(1, givens.length))
  givens.forEach((c, n) => {
    const delay = 120 + n * stagger + rand(0, 20)
    const duration = CARD * rand(0.9, 1.1)
    const dx = deck.x - c.x + rand(-12, 12)
    const dy = deck.y - c.y
    const spin = rand(-50, 50)
    const p = 'perspective(500px)'
    play(c.cell, [
      { transform: `${p} translate(${dx}px, ${dy}px) rotate(${spin}deg) rotateY(180deg) scale(0.5)`, opacity: 0, zIndex: 3 },
      { opacity: 1, offset: 0.08, zIndex: 3 },
      { transform: `${p} translate(${dx * 0.05}px, ${dy * 0.05 - 14}px) rotate(${spin * 0.1}deg) rotateY(25deg) scale(1.14)`, opacity: 1, offset: 0.68, zIndex: 3 },
      { transform: `${p} translate(0, 2px) rotate(0) rotateY(0) scale(0.95)`, opacity: 1, offset: 0.84, zIndex: 3 },
      { transform: `${p} translate(0, 0) rotate(0) rotateY(0) scale(1)`, opacity: 1, zIndex: 3 }
    ], { duration, delay, easing: 'cubic-bezier(0.3, 0.6, 0.35, 1)' })
    // Face down until it turns over.
    const number = c.cell.querySelector('.number')
    if (number) {
      play(number, [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.58 }, { opacity: 1 }], { duration, delay })
    }
    const land = delay + duration * 0.84
    end = Math.max(end, land)
  })

  // The number pad pops in as the last cards land.
  document.querySelectorAll<HTMLElement>('.pad .digit, .pad .tools button').forEach((button, n) => {
    play(button, [
      { transform: 'translateY(16px) scale(0.6)', opacity: 0 },
      { transform: 'translateY(-3px) scale(1.06)', opacity: 1, offset: 0.7 },
      { transform: 'none', opacity: 1 }
    ], { duration: 380, delay: Math.max(0, end - 300) + n * 35, easing: 'ease-out' })
  })
}
