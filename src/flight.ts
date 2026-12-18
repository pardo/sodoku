import { nextTick } from 'vue'
import { numberPlacedListeners } from './store'

const DURATION = 700

const rand = (min: number, max: number) => min + Math.random() * (max - min)

/**
 * When a number is placed, a copy of it lifts off its number pad button and
 * flies in an arc to the cell, landing where the real digit then shows.
 */
async function fly (index: number, digit: number, remote: boolean) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  await nextTick()
  const from = document.querySelector<HTMLElement>(`.pad .digit[data-digit="${digit}"]`)
  const cell = document.querySelector<HTMLElement>(`.cell[data-index="${index}"]`)
  const target = cell?.querySelector<HTMLElement>('.number')
  if (!from || !cell || !target) return

  const a = from.querySelector('.value')?.getBoundingClientRect() ?? from.getBoundingClientRect()
  const b = target.getBoundingClientRect()
  const style = getComputedStyle(target)
  const size = parseFloat(style.fontSize)
  const startScale = (parseFloat(getComputedStyle(from.querySelector('.value') ?? from).fontSize) || size) / size

  const ghost = document.createElement('span')
  ghost.className = 'flying-digit'
  ghost.textContent = String(digit)
  ghost.style.fontSize = `${size}px`
  ghost.style.fontWeight = style.fontWeight
  // A conflict only shows once it lands, so fly in the plain digit colour.
  ghost.style.color = remote ? 'var(--remote)' : 'var(--entered)'
  document.body.append(ghost)

  // Positions are for the ghost's centre.
  const sx = a.left + a.width / 2
  const sy = a.top + a.height / 2
  const ex = b.left + b.width / 2
  const ey = b.top + b.height / 2
  // Arc up and over, higher for longer flights. Every throw is a little different:
  // how high it goes, which way it curves, where the peak falls, and how it spins.
  const dist = Math.hypot(ex - sx, ey - sy)
  const lift = Math.min(70, 15 + dist * 0.1) * rand(0.5, 1.4)
  const curve = rand(-0.25, 0.25) * dist
  const peak = rand(0.4, 0.6)
  const mx = sx + (ex - sx) * peak + curve
  const my = Math.min(sy, ey) - lift
  const at = (x: number, y: number, s: number, r: number) =>
    `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s}) rotate(${r}deg)`
  const spin = (Math.random() < 0.5 ? -1 : 1) * rand(5, 28)
  const grow = rand(1.2, 1.55)
  const duration = DURATION * rand(0.85, 1.2)

  // The cell's own digit waits until the flying one lands.
  const token = String(Math.random())
  target.dataset.flight = token
  target.style.visibility = 'hidden'

  const flight = ghost.animate(
    [
      { transform: at(sx, sy, startScale, 0), opacity: 0.6 },
      { transform: at(mx, my, grow, spin), opacity: 1, offset: peak },
      { transform: at(ex, ey, 1, 0), opacity: 1 }
    ],
    { duration, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'forwards' }
  )
  try { await flight.finished } catch { /* cancelled */ }
  ghost.remove()
  if (target.dataset.flight === token) {
    target.style.visibility = ''
    delete target.dataset.flight
    // A little bump as it lands.
    target.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'ease-out' })
    from.animate([{ filter: 'brightness(1.4)' }, { filter: 'brightness(1)' }], { duration: 250 })
  }
}

numberPlacedListeners.push((index, digit, remote) => { fly(index, digit, remote) })
