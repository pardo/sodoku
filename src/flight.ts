import { nextTick } from 'vue'

const DURATION = 700

const rand = (min: number, max: number) => min + Math.random() * (max - min)
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

type Point = { x: number, y: number }

const centre = (r: DOMRect): Point => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
const padButton = (digit: number) => document.querySelector<HTMLElement>(`.pad .digit[data-digit="${digit}"]`)

/**
 * Throws a copy of a digit from one point to another along an arc. Every throw
 * is a little different: how high it goes, which way it curves, where the peak
 * falls, how much it grows and spins, and how long it takes.
 */
function arc (digit: number, from: Point, to: Point, opts: { size: number, weight: string, color: string, startScale: number, endScale: number, endOpacity: number, duration: number }) {
  const ghost = document.createElement('span')
  ghost.className = 'flying-digit'
  ghost.textContent = String(digit)
  ghost.style.fontSize = `${opts.size}px`
  ghost.style.fontWeight = opts.weight
  ghost.style.color = opts.color
  document.body.append(ghost)

  const dist = Math.hypot(to.x - from.x, to.y - from.y)
  const lift = Math.min(70, 15 + dist * 0.1) * rand(0.5, 1.4)
  const curve = rand(-0.25, 0.25) * dist
  const peak = rand(0.4, 0.6)
  const mx = from.x + (to.x - from.x) * peak + curve
  const my = Math.min(from.y, to.y) - lift
  const at = (x: number, y: number, s: number, r: number) =>
    `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s}) rotate(${r}deg)`
  const spin = (Math.random() < 0.5 ? -1 : 1) * rand(5, 28)

  const flight = ghost.animate(
    [
      { transform: at(from.x, from.y, opts.startScale, 0), opacity: 0.6 },
      { transform: at(mx, my, rand(1.2, 1.55), spin), opacity: 1, offset: peak },
      { transform: at(to.x, to.y, opts.endScale, 0), opacity: opts.endOpacity }
    ],
    { duration: opts.duration * rand(0.85, 1.2), easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'forwards' }
  )
  return flight.finished.catch(() => undefined).then(() => ghost.remove())
}

/**
 * A placed number: a copy lifts off its number pad button and flies to the cell,
 * and the cell's digit shows once it lands. Resolves when it has landed.
 */
export async function fly (index: number, digit: number, remote: boolean) {
  if (reducedMotion()) return
  await nextTick()
  const from = padButton(digit)
  const target = document.querySelector<HTMLElement>(`.cell[data-index="${index}"] .number`)
  if (!from || !target) return

  const value = from.querySelector<HTMLElement>('.value') ?? from
  const style = getComputedStyle(target)
  const size = parseFloat(style.fontSize)

  // The cell's own digit waits until the flying one lands.
  const token = String(Math.random())
  target.dataset.flight = token
  target.style.visibility = 'hidden'

  await arc(digit, centre(value.getBoundingClientRect()), centre(target.getBoundingClientRect()), {
    size,
    weight: style.fontWeight,
    // A conflict only shows once it lands, so fly in the plain digit colour.
    color: remote ? 'var(--remote)' : 'var(--entered)',
    startScale: (parseFloat(getComputedStyle(value).fontSize) || size) / size,
    endScale: 1,
    endOpacity: 1,
    duration: DURATION
  })
  if (target.dataset.flight !== token) return
  target.style.visibility = ''
  delete target.dataset.flight
  // A little bump as it lands.
  target.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'ease-out' })
  from.animate([{ filter: 'brightness(1.4)' }, { filter: 'brightness(1)' }], { duration: 250 })
}

/** Where an undone digit sits on screen, taken before the board changes. */
export function digitRect (index: number) {
  const el = document.querySelector<HTMLElement>(`.cell[data-index="${index}"] .number`)
  if (!el) return null
  const style = getComputedStyle(el)
  return { rect: el.getBoundingClientRect(), size: parseFloat(style.fontSize), weight: style.fontWeight }
}

/** Undo: the digit lifts out of its cell and flies back into its number pad button. */
export async function flyBack (digit: number, start: NonNullable<ReturnType<typeof digitRect>>) {
  if (reducedMotion()) return
  await nextTick()
  const button = padButton(digit)
  const value = button?.querySelector<HTMLElement>('.value') ?? button
  const from = centre(start.rect)
  const to = value ? centre(value.getBoundingClientRect()) : { x: from.x, y: from.y - 60 }
  const endScale = value ? (parseFloat(getComputedStyle(value).fontSize) || start.size) / start.size : 0.5
  await arc(digit, from, to, {
    size: start.size,
    weight: start.weight,
    color: 'var(--entered)',
    startScale: 1,
    endScale,
    endOpacity: value ? 0.7 : 0,
    duration: DURATION * 0.85
  })
  button?.animate([{ transform: 'scale(1.12)', filter: 'brightness(1.4)' }, { transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 260, easing: 'ease-out' })
}
