import { ref, watch } from 'vue'

/**
 * The error sound, synthesised with Web Audio so there is no file to load, and
 * vibration on phones that support it. Both are switched off together.
 */

const KEY = 'sodoku:sound'
export const soundOn = ref(localStorage.getItem(KEY) !== 'off')
watch(soundOn, on => localStorage.setItem(KEY, on ? 'on' : 'off'))

let ctx: AudioContext | null = null
let master: GainNode | null = null

/** The audio context, created on first use (browsers only allow it after a tap). */
function audio (): AudioContext | null {
  if (!soundOn.value) return null
  if (!ctx) {
    try {
      ctx = new AudioContext()
    } catch {
      return null
    }
    master = ctx.createGain()
    master.gain.value = 0.5
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

/** A pitched tone with a quick attack and an exponential tail. */
function tone (freq: number, { type = 'sine' as OscillatorType, gain = 0.2, attack = 0.005, decay = 0.2, at = 0, to = 0 } = {}) {
  const a = audio()
  if (!a || !master) return
  const t = a.currentTime + at
  const osc = a.createOscillator()
  const g = a.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + attack + decay)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  osc.connect(g).connect(master)
  osc.start(t)
  osc.stop(t + attack + decay + 0.05)
}

export function vibrate (pattern: number | number[]) {
  if (!soundOn.value) return
  try { navigator.vibrate?.(pattern) } catch { /* not supported */ }
}

export const sfx = {
  /** A wrong number: a low double buzz. */
  conflict () {
    tone(150, { type: 'square', gain: 0.06, decay: 0.08 })
    tone(140, { type: 'square', gain: 0.06, decay: 0.1, at: 0.11 })
    vibrate([25, 40, 25])
  }
}
