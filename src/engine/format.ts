// The text form of a game, used by share links and to sync players:
//
//   <variant>~<grade>~<clues>~<cells>
//
// <clues> lists the jigsaw regions and the clues, separated by `;`. Cell
// indexes are two base-36 characters each. <cells> has, for every cell: an
// optional `!` (a given), its digit or `.`, then `(digits)` for notes. Digits
// above 9 are the letters A–G.
//
// Links from before variants had only the cells, for a classic grid numbered
// column by column; they still load.

import { compile, type Cell, type Clue, type Def } from './rules'
import { regionsValid } from './shape'
import { GRADES, type Grade } from './generate'
import { VARIANTS, isVariant } from './variants'

export const SYMBOLS = '123456789ABCDEFG'
export const symbol = (digit: number) => SYMBOLS[digit - 1]

export interface Game {
  def: Def
  grade: Grade | null
  board: Cell[]
  editable: boolean[]
  notes: number[]
}

const cellCode = (i: number) => i.toString(36).padStart(2, '0')

function readCells (text: string, count: number): number[] {
  if (text.length % 2) throw new Error('Bad cell list')
  const cells: number[] = []
  for (let k = 0; k < text.length; k += 2) {
    const i = Number.parseInt(text.slice(k, k + 2), 36)
    if (!(i >= 0 && i < count)) throw new Error('Bad cell')
    cells.push(i)
  }
  return cells
}

export function encodeClue (clue: Clue): string {
  switch (clue.t) {
    case 'cage': return `c${clue.sum}:${clue.cells.map(cellCode).join('')}`
    case 'thermo': return `t${clue.cells.map(cellCode).join('')}`
    case 'arrow': return `a${clue.cells.map(cellCode).join('')}`
    case 'kropki': return `${clue.black ? 'b' : 'w'}${cellCode(clue.a)}${cellCode(clue.b)}`
    case 'xv': return `${clue.x ? 'x' : 'v'}${cellCode(clue.a)}${cellCode(clue.b)}`
    case 'gt': return `g${cellCode(clue.a)}${cellCode(clue.b)}`
    case 'sandwich': return `s${clue.line}:${clue.sum}`
    case 'little': return `l${clue.sum}:${clue.cells.map(cellCode).join('')}`
    case 'parity': return `${clue.even ? 'e' : 'o'}${cellCode(clue.cell)}`
  }
}

export function decodeClue (text: string, count: number): Clue {
  const kind = text[0]
  const body = text.slice(1)
  const numbered = () => {
    const [n, cells] = body.split(':')
    const value = Number(n)
    if (!Number.isInteger(value) || value < 0 || cells === undefined) throw new Error('Bad clue')
    return [value, readCells(cells, count)] as const
  }
  switch (kind) {
    case 'c': { const [sum, cells] = numbered(); return { t: 'cage', cells, sum } }
    case 'l': { const [sum, cells] = numbered(); return { t: 'little', cells, sum } }
    case 't': return { t: 'thermo', cells: readCells(body, count) }
    case 'a': return { t: 'arrow', cells: readCells(body, count) }
    case 'w': case 'b': case 'x': case 'v': case 'g': {
      const [a, b] = readCells(body, count)
      if (b === undefined) throw new Error('Bad clue')
      if (kind === 'g') return { t: 'gt', a, b }
      return kind === 'w' || kind === 'b' ? { t: 'kropki', a, b, black: kind === 'b' } : { t: 'xv', a, b, x: kind === 'x' }
    }
    case 's': {
      const [line, sum] = body.split(':').map(Number)
      if (!Number.isInteger(line) || !Number.isInteger(sum)) throw new Error('Bad clue')
      return { t: 'sandwich', line, sum }
    }
    case 'e': case 'o': return { t: 'parity', cell: readCells(body, count)[0], even: kind === 'e' }
  }
  throw new Error(`Unknown clue ${kind}`)
}

function encodeCells (game: Game): string {
  return game.board.map((v, i) => {
    let notes = ''
    for (let d = 1; d <= SYMBOLS.length; d++) if (game.notes[i] & (1 << (d - 1))) notes += symbol(d)
    return (game.editable[i] ? '' : '!') + (v ? symbol(v) : '.') + (notes ? `(${notes})` : '')
  }).join('')
}

function decodeCells (text: string, size: number) {
  const board: Cell[] = []
  const editable: boolean[] = []
  const notes: number[] = []
  const digit = (c: string | undefined) => {
    const d = c === undefined ? 0 : SYMBOLS.indexOf(c.toUpperCase()) + 1
    return d >= 1 && d <= size ? d : 0
  }
  const chars = [...text]
  let c = chars.shift()
  while (c !== undefined) {
    const given = c === '!'
    if (given) c = chars.shift()
    const n = digit(c)
    if (c !== '.' && !n) throw new Error(`Invalid board state: ${text}`)
    board.push(n || null)
    editable.push(!given)
    let mask = 0
    c = chars.shift()
    if (c === '(') {
      c = chars.shift()
      while (c !== ')' && c !== undefined) {
        const d = digit(c)
        if (d) mask |= 1 << (d - 1)
        c = chars.shift()
      }
      c = chars.shift()
    }
    notes.push(mask)
  }
  return { board, editable, notes }
}

export function encodeGame (game: Game): string {
  const parts = [
    ...(game.def.regions ? [`r${game.def.regions.map(g => g.toString(36)).join('')}`] : []),
    ...game.def.clues.map(encodeClue)
  ]
  return [game.def.variant, game.grade ?? '', parts.join(';'), encodeCells(game)].join('~')
}

export function decodeGame (text: string): Game {
  if (!text.includes('~')) return decodeLegacy(text)
  const [variant, grade, parts, cells, ...rest] = text.split('~')
  if (!isVariant(variant) || cells === undefined || rest.length) throw new Error('Invalid game')
  const info = VARIANTS[variant]
  const def: Def = { variant, clues: [] }
  const count = info.shape === 'samurai' ? 369 : info.size * info.size
  for (const part of parts ? parts.split(';') : []) {
    if (part[0] === 'r') {
      def.regions = [...part.slice(1)].map(ch => Number.parseInt(ch, 36))
      if (!regionsValid(info.size, def.regions)) throw new Error('Bad regions')
    } else {
      def.clues.push(decodeClue(part, count))
    }
  }
  if (info.shape === 'jigsaw' && !def.regions) throw new Error('Missing regions')
  const { board, editable, notes } = decodeCells(cells, info.size)
  if (board.length !== compile(def).shape.count) throw new Error('Wrong number of cells')
  return { def, grade: grade in GRADES ? grade as Grade : null, board, editable, notes }
}

/** A classic board from an old link, numbered column by column: turned to row order. */
function decodeLegacy (text: string): Game {
  const old = decodeCells(text, 9)
  if (old.board.length !== 81) throw new Error(`Invalid board state: ${text}`)
  const flip = <T>(list: T[]) => list.map((_, i) => list[(i % 9) * 9 + Math.floor(i / 9)])
  return { def: { variant: 'classic', clues: [] }, grade: null, board: flip(old.board), editable: flip(old.editable), notes: flip(old.notes) }
}
