// Compiles a puzzle definition (variant, jigsaw regions and clues) into the
// constraints the solver works with, and checks a board against them.

import { at, neighbours, samuraiShape, shapeUnits, squareShape, type Shape } from './shape'
import { VARIANTS, WINDOKU_BOXES, diagonals, type Variant, type VariantId } from './variants'

export type Level = 1 | 2 | 3 | 4
export type Cell = number | null

export type Clue =
  /** Killer cage: the cells add up to `sum` and never repeat. */
  | { t: 'cage', cells: number[], sum: number }
  /** Digits rise strictly from cells[0] (the bulb). */
  | { t: 'thermo', cells: number[] }
  /** cells[0] is the circle; the rest are the shaft, which adds up to it. */
  | { t: 'arrow', cells: number[] }
  /** White: consecutive digits; black: one is double the other. */
  | { t: 'kropki', a: number, b: number, black: boolean }
  /** X: the digits add up to 10; V: to 5. */
  | { t: 'xv', a: number, b: number, x: boolean }
  /** The digit in `a` is greater than the one in `b`. */
  | { t: 'gt', a: number, b: number }
  /** Sum of the digits between the 1 and the 9 of a line (rows 0…n-1, then columns n…2n-1). */
  | { t: 'sandwich', line: number, sum: number }
  /** Little killer: the diagonal from cells[0] inward adds up to `sum`. */
  | { t: 'little', cells: number[], sum: number }
  /** The cell holds an even (or odd) digit. */
  | { t: 'parity', cell: number, even: boolean }

export interface Def {
  variant: VariantId
  /** Jigsaw only: region id of every cell, row-major. */
  regions?: number[]
  clues: Clue[]
}

/** A relation between two cells: okA[x] is the mask of digits b may hold when a holds x. */
export interface Pair { a: number, b: number, okA: number[], okB: number[], level: Level }
/** sum(weights[k] * cells[k]) = target. */
export interface Sum {
  cells: number[]
  weights: number[]
  target: number
  level: Level
  /** Follows from other clues (killer innies and outies), so never checked on the board. */
  derived?: boolean
}

export interface Rules {
  def: Def
  variant: Variant
  shape: Shape
  size: number
  /** Mask with a bit for every digit (bit d-1 is digit d). */
  all: number
  /** Groups that hold every digit once. */
  units: number[][]
  /** Units of each sub-grid's rows and columns, for fish. */
  lines: { rows: number[][], cols: number[][] }[]
  /**
   * For locked candidates: when a digit's spots in `unit` all fall in `shared`
   * (its overlap with another unit), it leaves the rest of that other unit.
   */
  overlaps: { unit: number[], shared: Set<number>, rest: number[] }[]
  /** Cells that can never hold the same digit as each cell. */
  peers: number[][]
  sees: Uint8Array
  /** Cells sharing a unit with each cell (what the board highlights). */
  related: Set<number>[]
  pairs: Pair[]
  sums: Sum[]
  thermos: number[][]
  sandwiches: { cells: number[], sum: number }[]
  /** Candidate mask each cell starts with (parity clues narrow it). */
  start: number[]
}

export const bit = (digit: number) => 1 << (digit - 1)

const RELATIONS = {
  white: (x: number, y: number) => Math.abs(x - y) === 1,
  black: (x: number, y: number) => x === 2 * y || y === 2 * x,
  x: (x: number, y: number) => x + y === 10,
  v: (x: number, y: number) => x + y === 5,
  gt: (x: number, y: number) => x > y,
  apart: (x: number, y: number) => Math.abs(x - y) !== 1
}

function pair (a: number, b: number, rel: (x: number, y: number) => boolean, size: number, level: Level = 1): Pair {
  const okA = [0]
  const okB = [0]
  for (let x = 1; x <= size; x++) {
    let ma = 0
    let mb = 0
    for (let y = 1; y <= size; y++) {
      if (rel(x, y)) ma |= bit(y)
      if (rel(y, x)) mb |= bit(y)
    }
    okA.push(ma)
    okB.push(mb)
  }
  return { a, b, okA, okB, level }
}

export function makeShape (def: Def): Shape {
  const variant = VARIANTS[def.variant]
  if (variant.shape === 'samurai') return samuraiShape()
  return squareShape(variant.size, variant.shape === 'jigsaw' ? def.regions : undefined)
}

/** The cells of a sandwich line, in order. */
export function lineCells (shape: Shape, line: number): number[] {
  const g = shape.grids[0]
  return line < shape.size ? g.rows[line] : g.cols[line - shape.size]
}

const cache = new WeakMap<Def, Rules>()

export function compile (def: Def): Rules {
  const hit = cache.get(def)
  if (hit) return hit
  const variant = VARIANTS[def.variant]
  const shape = makeShape(def)
  const { size, count } = shape
  const all = (1 << size) - 1

  const units = shapeUnits(shape)
  if (variant.diagonal) units.push(...diagonals(size))
  if (variant.windoku) units.push(...WINDOKU_BOXES)

  const sees = new Uint8Array(count * count)
  const link = (a: number, b: number) => {
    if (a === b) return
    sees[a * count + b] = 1
    sees[b * count + a] = 1
  }
  const linkAll = (cells: number[]) => cells.forEach((a, k) => cells.slice(k + 1).forEach(b => link(a, b)))
  units.forEach(linkAll)
  const related = Array.from({ length: count }, (_, i) => {
    const set = new Set<number>()
    for (let j = 0; j < count; j++) if (sees[i * count + j]) set.add(j)
    return set
  })

  const steps = (moves: number[][]) => shape.row.forEach((r, i) => {
    for (const [dr, dc] of moves) {
      const j = at(shape, r + dr, shape.col[i] + dc)
      if (j >= 0) link(i, j)
    }
  })
  if (variant.antiKnight) steps([[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]])
  if (variant.antiKing) steps([[1, 1], [1, -1], [-1, 1], [-1, -1]])

  const pairs: Pair[] = []
  const sums: Sum[] = []
  const thermos: number[][] = []
  const sandwiches: Rules['sandwiches'] = []
  const start = Array(count).fill(all)
  const even = Array.from({ length: size }, (_, k) => k + 1).filter(d => d % 2 === 0).reduce((m, d) => m | bit(d), 0)

  if (variant.nonConsecutive) {
    neighbours(shape).forEach((near, i) => near.forEach(j => { if (i < j) pairs.push(pair(i, j, RELATIONS.apart, size)) }))
  }

  for (const clue of def.clues) {
    switch (clue.t) {
      case 'cage':
        linkAll(clue.cells)
        sums.push({ cells: clue.cells, weights: clue.cells.map(() => 1), target: clue.sum, level: clue.cells.length <= 3 ? 1 : 2 })
        break
      case 'thermo':
        linkAll(clue.cells)
        thermos.push(clue.cells)
        break
      case 'arrow':
        sums.push({ cells: clue.cells, weights: clue.cells.map((_, k) => (k ? 1 : -1)), target: 0, level: clue.cells.length <= 3 ? 1 : 2 })
        break
      case 'kropki':
        pairs.push(pair(clue.a, clue.b, clue.black ? RELATIONS.black : RELATIONS.white, size))
        break
      case 'xv':
        pairs.push(pair(clue.a, clue.b, clue.x ? RELATIONS.x : RELATIONS.v, size))
        break
      case 'gt':
        pairs.push(pair(clue.a, clue.b, RELATIONS.gt, size))
        break
      case 'sandwich':
        sandwiches.push({ cells: lineCells(shape, clue.line), sum: clue.sum })
        break
      case 'little':
        sums.push({ cells: clue.cells, weights: clue.cells.map(() => 1), target: clue.sum, level: clue.cells.length <= 3 ? 1 : 2 })
        break
      case 'parity':
        start[clue.cell] &= clue.even ? even : all & ~even
        break
    }
  }

  if (variant.clues === 'killer') sums.push(...innies(shape, def.clues))

  const peers = Array.from({ length: count }, (_, i) => {
    const list: number[] = []
    for (let j = 0; j < count; j++) if (sees[i * count + j]) list.push(j)
    return list
  })

  const overlaps: Rules['overlaps'] = []
  units.forEach((a, k) => units.slice(k + 1).forEach(b => {
    const inB = new Set(b)
    const shared = new Set(a.filter(c => inB.has(c)))
    if (shared.size < 2 || shared.size === a.length) return
    overlaps.push({ unit: a, shared, rest: b.filter(c => !shared.has(c)) })
    overlaps.push({ unit: b, shared, rest: a.filter(c => !shared.has(c)) })
  }))

  const rules: Rules = {
    def,
    variant,
    shape,
    size,
    all,
    units,
    lines: shape.grids.map(g => ({ rows: g.rows, cols: g.cols })),
    overlaps,
    peers,
    sees,
    related,
    pairs,
    sums,
    thermos,
    sandwiches,
    start
  }
  cache.set(def, rules)
  return rules
}

/**
 * Killer "45 rule": a row, column or box (or a band of up to three rows or
 * columns) adds up to 45 each. The cages wholly inside it leave a known total
 * for the cells that are left over (innies); the cages that poke out of it leave
 * a known total for the cells outside (outies). Kept when there are 1–5 cells.
 */
function innies (shape: Shape, clues: Clue[]): Sum[] {
  const cages = clues.filter((c): c is Extract<Clue, { t: 'cage' }> => c.t === 'cage')
  const cageOf = new Map<number, number>()
  cages.forEach((cage, k) => cage.cells.forEach(c => cageOf.set(c, k)))
  if (cageOf.size !== shape.count) return []
  const total = shape.size * (shape.size + 1) / 2
  const houses: { cells: number[], k: number }[] = []
  const g = shape.grids[0]
  for (const lines of [g.rows, g.cols]) {
    for (let k = 1; k <= 3; k++) {
      for (let s = 0; s + k <= lines.length; s++) houses.push({ cells: lines.slice(s, s + k).flat(), k })
    }
  }
  for (const box of g.regions) houses.push({ cells: box, k: 1 })

  const sums: Sum[] = []
  const seen = new Set<string>()
  const add = (cells: number[], target: number) => {
    if (cells.length < 1 || cells.length > 5) return
    const key = [...cells].sort((a, b) => a - b).join(',') + '=' + target
    if (seen.has(key)) return
    seen.add(key)
    sums.push({ cells, weights: cells.map(() => 1), target, level: 2, derived: true })
  }
  for (const { cells, k } of houses) {
    const inside = new Set(cells)
    const touching = [...new Set(cells.map(c => cageOf.get(c)!))]
    const whole = touching.filter(n => cages[n].cells.every(c => inside.has(c)))
    const partial = touching.filter(n => !whole.includes(n))
    if (!partial.length) continue
    const wholeSum = whole.reduce((s, n) => s + cages[n].sum, 0)
    const innieCells = cells.filter(c => partial.includes(cageOf.get(c)!))
    add(innieCells, total * k - wholeSum)
    const outieCells = partial.flatMap(n => cages[n].cells.filter(c => !inside.has(c)))
    add(outieCells, partial.reduce((s, n) => s + cages[n].sum, 0) + wholeSum - total * k)
  }
  return sums
}

/** Cells that break a rule on this board: repeats, and clues that can no longer be met. */
export function violations (rules: Rules, board: Cell[]): Set<number> {
  const bad = new Set<number>()
  const { count, size } = rules.shape
  for (let i = 0; i < count; i++) {
    const v = board[i]
    if (v === null) continue
    if (!(rules.start[i] & bit(v))) bad.add(i)
    for (const p of rules.peers[i]) if (board[p] === v) bad.add(i)
  }
  for (const { a, b, okA } of rules.pairs) {
    const x = board[a]
    const y = board[b]
    if (x !== null && y !== null && !(okA[x] & bit(y))) bad.add(a).add(b)
  }
  for (const { cells, weights, target, derived } of rules.sums) {
    if (derived) continue
    let lo = 0
    let hi = 0
    cells.forEach((c, k) => {
      const v = board[c]
      const w = weights[k]
      lo += v !== null ? w * v : Math.min(w, w * size)
      hi += v !== null ? w * v : Math.max(w, w * size)
    })
    if (target < lo || target > hi) cells.forEach(c => { if (board[c] !== null) bad.add(c) })
  }
  for (const cells of rules.thermos) {
    cells.forEach((c, k) => {
      const v = board[c]
      if (v === null) return
      if (v < k + 1 || v > size - (cells.length - 1 - k)) bad.add(c)
      cells.slice(k + 1).forEach((d, j) => {
        const w = board[d]
        if (w !== null && w - v < j + 1) bad.add(c).add(d)
      })
    })
  }
  for (const { cells, sum } of rules.sandwiches) {
    if (cells.some(c => board[c] === null)) continue
    const values = cells.map(c => board[c]!)
    const a = values.indexOf(1)
    const b = values.indexOf(size)
    if (a < 0 || b < 0) continue
    const between = values.slice(Math.min(a, b) + 1, Math.max(a, b)).reduce((s, v) => s + v, 0)
    if (between !== sum) cells.forEach(c => bad.add(c))
  }
  return bad
}

/** Whether a full board solves the puzzle. */
export function isSolution (rules: Rules, board: Cell[]): boolean {
  return board.length === rules.shape.count && board.every(v => v !== null) && violations(rules, board).size === 0
}
