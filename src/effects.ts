import { deal } from './deal'
import { digitRect, fly, flyBack, reducedMotion } from './flight'
import { sfx } from './sound'
import { digitCounts, digitTotal, gameListeners, hasError, rules, state } from './store'

const cell = (i: number) => document.querySelector<HTMLElement>(`.cell[data-index="${i}"]`)
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

/** A wrong number: its cell shakes, and the cells it clashes with flash. */
function conflict (index: number, digit: number) {
  sfx.conflict()
  if (reducedMotion()) return
  cell(index)?.animate(
    [0, -7, 7, -6, 6, -3, 3, 0].map(x => ({ transform: `translateX(${x}px)` })),
    { duration: 420, easing: 'ease-out' }
  )
  const error = css('--error') || '#f33'
  for (const p of rules.value.peers[index]) {
    if (state.board[p] !== digit) continue
    cell(p)?.animate(
      [
        { boxShadow: `inset 0 0 0 0 ${error}` },
        { boxShadow: `inset 0 0 0 4px ${error}`, offset: 0.25 },
        { boxShadow: `inset 0 0 0 0 ${error}` }
      ],
      { duration: 700, iterations: 2, easing: 'ease-in-out' }
    )
  }
}

/** Every one of a digit is in: they pulse together in a wave, and its pad button flips over. */
function digitComplete (digit: number) {
  if (reducedMotion()) return
  const cells = state.board.map((v, i) => (v === digit ? i : -1)).filter(i => i >= 0)
  // Cells are numbered row by row, so the wave runs down the board.
  const step = Math.min(55, 900 / cells.length)
  const glow = css('--entered') || '#fff'
  cells.forEach((i, n) => {
    cell(i)?.animate(
      [
        { transform: 'scale(1)', filter: 'brightness(1)', boxShadow: `0 0 0 0 ${glow}`, zIndex: 1 },
        { transform: 'scale(1.18)', filter: 'brightness(1.5)', boxShadow: `0 0 18px 2px ${glow}`, zIndex: 1, offset: 0.35 },
        { transform: 'scale(1)', filter: 'brightness(1)', boxShadow: `0 0 0 0 ${glow}`, zIndex: 1 }
      ],
      { duration: 520, delay: n * step, easing: 'ease-out' }
    )
  })
  document.querySelector<HTMLElement>(`.pad .digit[data-digit="${digit}"]`)?.animate(
    [{ transform: 'perspective(300px) rotateY(0)' }, { transform: 'perspective(300px) rotateY(360deg)' }],
    { duration: 700, delay: 150, easing: 'cubic-bezier(0.5, 0, 0.3, 1.3)' }
  )
}

gameListeners.add(async event => {
  switch (event.t) {
    case 'place': {
      await fly(event.i, event.d, event.remote)
      // It may have been changed again while it was in the air.
      if (state.board[event.i] !== event.d) return
      if (hasError(event.i)) {
        if (!event.remote) conflict(event.i, event.d)
      } else if (digitCounts.value[event.d] === digitTotal.value && state.board.every((v, i) => v !== event.d || !hasError(i))) {
        digitComplete(event.d)
      }
      return
    }
    case 'undo': {
      for (const { i, from, to } of event.changes) {
        const start = from !== null ? digitRect(i) : null
        if (from !== null && start) flyBack(from, start)
        if (to !== null) fly(i, to, false)
      }
      return
    }
    case 'newPuzzle':
      return deal()
  }
})
