// A candidate-based solver that works like a person: it repeats the easiest
// deduction that makes progress, and grades a puzzle by the hardest one it
// needed. Every deduction is sound, so a puzzle it completes has exactly one
// solution, which is what the generator relies on.
//
// Levels (after HoDoKu and SudokuWiki, see docs/variants.md):
//   1  singles, and what a clue gives directly: cage combinations of up to three
//      cells, thermometer bounds, kropki/XV/greater-than pairs, short arrows and
//      diagonals, where a sandwich's 1 and 9 can go, parity
//   2  locked candidates (any two overlapping units), naked and hidden pairs,
//      killer innies and outies, bigger cages, longer arrows and diagonals
//   3  naked and hidden triples, X-wing, swordfish, XY-wing
//   4  none of that is enough: it needs trial and error

import { bit, isSolution, type Cell, type Level, type Rules, type Sum } from './rules'

const POP = new Uint8Array(1 << 16)
for (let m = 1; m < POP.length; m++) POP[m] = POP[m >> 1] + (m & 1)
const pop = (m: number) => POP[m]
const lowest = (m: number) => 32 - Math.clz32(m & -m)
const highest = (m: number) => 32 - Math.clz32(m)

function digitsOf (mask: number): number[] {
  const digits: number[] = []
  for (let d = 1; mask >> (d - 1); d++) if (mask & bit(d)) digits.push(d)
  return digits
}

function combinations<T> (items: T[], k: number): T[][] {
  if (k === 0) return [[]]
  const result: T[][] = []
  for (let i = 0; i <= items.length - k; i++) {
    for (const rest of combinations(items.slice(i + 1), k - 1)) result.push([items[i], ...rest])
  }
  return result
}

function shuffle<T> (array: T[], random = Math.random): T[] {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[array[i], array[j]] = [array[j], array[i]]
  }
  return array
}

export class Grid {
  rules: Rules
  values: number[]
  /** Candidate mask of every cell; a solved cell keeps just its own digit. */
  dom: number[]
  dead = false

  constructor (rules: Rules, board: Cell[]) {
    this.rules = rules
    this.values = Array(rules.shape.count).fill(0)
    this.dom = rules.start.slice()
    board.forEach((v, i) => {
      if (v === null) return
      if (this.dom[i] & bit(v)) this.place(i, v)
      else this.dead = true
    })
  }

  place (cell: number, digit: number) {
    this.values[cell] = digit
    this.dom[cell] = bit(digit)
    const b = ~bit(digit)
    for (const p of this.rules.peers[cell]) this.dom[p] &= b
  }

  /** Removes `mask` from the candidates of `cells`; returns whether anything changed. */
  eliminate (cells: Iterable<number>, mask: number): boolean {
    let changed = false
    for (const c of cells) {
      if (this.dom[c] & mask) {
        this.dom[c] &= ~mask
        changed = true
      }
    }
    return changed
  }

  /** Keeps only `mask` in a cell; returns whether anything changed. */
  keep (cell: number, mask: number): boolean {
    if ((this.dom[cell] & mask) === this.dom[cell]) return false
    this.dom[cell] &= mask
    return true
  }

  get solved () { return this.values.every(v => v) }
  get broken () { return this.dead || this.dom.some(m => !m) }
}

// ---------------------------------------------------------------------------
// Singles

function singles (g: Grid): boolean {
  let progress = false
  const { dom, values } = g
  for (let i = 0; i < dom.length; i++) {
    if (!values[i] && pop(dom[i]) === 1) {
      g.place(i, lowest(dom[i]))
      progress = true
    }
  }
  const { units, size } = g.rules
  for (const unit of units) {
    for (let d = 1; d <= size; d++) {
      const b = bit(d)
      let spot = -1
      let n = 0
      for (const c of unit) {
        if (dom[c] & b) {
          spot = c
          if (++n > 1) break
        }
      }
      if (n === 0) {
        g.dead = true
        return false
      }
      if (n === 1 && !values[spot]) {
        g.place(spot, d)
        progress = true
      }
    }
  }
  return progress
}

// ---------------------------------------------------------------------------
// Clue filters: each removes the candidates that no longer fit a clue.

function pairs (g: Grid, level: Level): boolean {
  let progress = false
  const { dom } = g
  for (const p of g.rules.pairs) {
    if (p.level !== level) continue
    let ma = 0
    let mb = 0
    for (let x = 1, m = dom[p.a]; m >> (x - 1); x++) if (m & bit(x) && p.okA[x] & dom[p.b]) ma |= bit(x)
    for (let y = 1, m = dom[p.b]; m >> (y - 1); y++) if (m & bit(y) && p.okB[y] & dom[p.a]) mb |= bit(y)
    if (g.keep(p.a, ma)) progress = true
    if (g.keep(p.b, mb)) progress = true
  }
  return progress
}

/** Thermometers: each cell must sit above the lowest the cells before it can be, and below the highest after it. */
function thermos (g: Grid): boolean {
  let progress = false
  const { dom, rules } = g
  const above = (x: number) => rules.all & ~((1 << x) - 1)
  const below = (y: number) => (y <= 1 ? 0 : (1 << (y - 1)) - 1)
  for (const cells of rules.thermos) {
    const n = cells.length
    const lo = Array(n).fill(0)
    const hi = Array(n).fill(rules.size + 1)
    let prev = 0
    for (let k = 0; k < n; k++) {
      const m = dom[cells[k]] & above(prev)
      prev = m ? lowest(m) : rules.size + 1
      lo[k] = prev
    }
    let next = rules.size + 1
    for (let k = n - 1; k >= 0; k--) {
      const m = dom[cells[k]] & below(next)
      next = m ? highest(m) : 0
      hi[k] = next
    }
    for (let k = 0; k < n; k++) {
      const mask = above(k ? lo[k - 1] : 0) & below(k < n - 1 ? hi[k + 1] : rules.size + 1)
      if (g.keep(cells[k], mask)) progress = true
    }
  }
  return progress
}

/**
 * The digits each cell can take in some assignment that meets a linear total
 * (cells that see each other differ). Null when nothing can be removed, or when
 * the search runs past its budget (then nothing is removed, which stays sound).
 */
export function sumSupport (g: Grid, cells: number[], weights: number[], target: number, budget = 2500): number[] | null {
  const n = cells.length
  const count = g.rules.shape.count
  const sees = g.rules.sees
  const order = cells.map((_, k) => k).sort((a, b) => pop(g.dom[cells[a]]) - pop(g.dom[cells[b]]))
  const cs = order.map(k => cells[k])
  const ws = order.map(k => weights[k])
  const ds = cs.map(c => digitsOf(g.dom[c]))
  const lo = Array(n + 1).fill(0)
  const hi = Array(n + 1).fill(0)
  for (let k = n - 1; k >= 0; k--) {
    if (!ds[k].length) return Array(n).fill(0)
    const a = ws[k] * ds[k][0]
    const b = ws[k] * ds[k][ds[k].length - 1]
    lo[k] = lo[k + 1] + Math.min(a, b)
    hi[k] = hi[k + 1] + Math.max(a, b)
  }
  const support = Array(n).fill(0)
  const full = cs.map(c => g.dom[c])
  const chosen = Array(n).fill(0)
  let nodes = 0
  let stop = false
  let complete = false
  const dfs = (k: number, s: number) => {
    if (++nodes > budget) {
      stop = true
      return
    }
    if (k === n) {
      if (s !== target) return
      for (let j = 0; j < n; j++) support[j] |= bit(chosen[j])
      complete = support.every((m, j) => m === full[j])
      return
    }
    if (s + lo[k] > target || s + hi[k] < target) return
    for (const d of ds[k]) {
      let clash = false
      for (let j = 0; j < k; j++) {
        if (chosen[j] === d && sees[cs[j] * count + cs[k]]) {
          clash = true
          break
        }
      }
      if (clash) continue
      chosen[k] = d
      dfs(k + 1, s + ws[k] * d)
      if (stop || complete) return
    }
  }
  dfs(0, 0)
  if (stop || complete) return null
  const out = Array(n)
  order.forEach((k, j) => { out[k] = support[j] })
  return out
}

function applySum (g: Grid, sum: Sum): boolean {
  if (sum.cells.every(c => g.values[c])) return false
  const support = sumSupport(g, sum.cells, sum.weights, sum.target)
  if (!support) return false
  let progress = false
  sum.cells.forEach((c, k) => { if (g.keep(c, support[k])) progress = true })
  return progress
}

function sums (g: Grid, level: Level): boolean {
  let progress = false
  for (const sum of g.rules.sums) if (sum.level === level && applySum(g, sum)) progress = true
  return progress
}

/** Sandwiches: try every place the 1 and the 9 could go, and keep what some placement allows. */
function sandwiches (g: Grid): boolean {
  let progress = false
  const { dom, rules } = g
  const one = bit(1)
  const top = bit(rules.size)
  const middle = rules.all & ~one & ~top
  for (const { cells, sum } of rules.sandwiches) {
    const n = cells.length
    const allowed = Array(n).fill(0)
    for (let p = 0; p < n; p++) {
      if (!(dom[cells[p]] & one)) continue
      for (let q = 0; q < n; q++) {
        if (q === p || !(dom[cells[q]] & top)) continue
        const [a, b] = p < q ? [p, q] : [q, p]
        const inner = cells.slice(a + 1, b)
        let support: number[] | null
        if (!inner.length) {
          if (sum !== 0) continue
          support = []
        } else {
          const saved = inner.map(c => dom[c])
          inner.forEach(c => { dom[c] &= middle })
          support = sumSupport(g, inner, inner.map(() => 1), sum)
          // Null means everything (left) is possible; a zero means this placement fails.
          if (!support) support = inner.map(c => dom[c])
          inner.forEach((c, k) => { dom[c] = saved[k] })
          if (support.some(m => !m)) continue
        }
        allowed[p] |= one
        allowed[q] |= top
        for (let k = 0; k < n; k++) {
          if (k === p || k === q) continue
          allowed[k] |= k > a && k < b ? support[k - a - 1] : dom[cells[k]] & middle
        }
      }
    }
    cells.forEach((c, k) => { if (g.keep(c, allowed[k])) progress = true })
  }
  return progress
}

// ---------------------------------------------------------------------------
// Classic techniques

/** Locked candidates: a digit confined to where two units overlap leaves the rest of the other unit. */
function lockedCandidates (g: Grid): boolean {
  const { dom } = g
  for (const { unit, shared, rest } of g.rules.overlaps) {
    for (let d = 1; d <= g.rules.size; d++) {
      const b = bit(d)
      let any = false
      let inside = true
      for (const c of unit) {
        if (dom[c] & b) {
          any = true
          if (!shared.has(c)) {
            inside = false
            break
          }
        }
      }
      if (any && inside && g.eliminate(rest, b)) return true
    }
  }
  return false
}

function nakedSubsets (g: Grid, size: number): boolean {
  for (const unit of g.rules.units) {
    const open = unit.filter(c => !g.values[c] && pop(g.dom[c]) <= size)
    if (open.length < size) continue
    for (const combo of combinations(open, size)) {
      const mask = combo.reduce((m, c) => m | g.dom[c], 0)
      if (pop(mask) !== size) continue
      if (g.eliminate(unit.filter(c => !combo.includes(c)), mask)) return true
    }
  }
  return false
}

function hiddenSubsets (g: Grid, size: number): boolean {
  const n = g.rules.size
  for (const unit of g.rules.units) {
    const digits: number[] = []
    for (let d = 1; d <= n; d++) {
      let k = 0
      for (const c of unit) if (g.dom[c] & bit(d)) k++
      if (k >= 2 && k <= size) digits.push(d)
    }
    if (digits.length < size) continue
    for (const combo of combinations(digits, size)) {
      const mask = combo.reduce((m, d) => m | bit(d), 0)
      const cells = unit.filter(c => g.dom[c] & mask)
      if (cells.length !== size) continue
      if (g.eliminate(cells, g.rules.all & ~mask)) return true
    }
  }
  return false
}

/** X-wing (size 2) and swordfish (size 3), within each grid's rows and columns. */
function fish (g: Grid, size: number): boolean {
  const { shape } = g.rules
  for (const { rows, cols } of g.rules.lines) {
    for (let d = 1; d <= g.rules.size; d++) {
      const b = bit(d)
      for (const [bases, covers, crossOf] of [[rows, cols, shape.col], [cols, rows, shape.row]] as const) {
        const first = covers.map(line => crossOf[line[0]])
        const lines = bases
          .map(line => ({ line, cross: [...new Set(line.filter(c => g.dom[c] & b).map(c => crossOf[c]))] }))
          .filter(({ cross }) => cross.length >= 2 && cross.length <= size)
        if (lines.length < size) continue
        for (const combo of combinations(lines, size)) {
          const cross = new Set(combo.flatMap(l => l.cross))
          if (cross.size !== size) continue
          const inBase = new Set(combo.flatMap(l => l.line))
          const targets = [...cross].flatMap(x => covers[first.indexOf(x)] ?? []).filter(c => !inBase.has(c))
          if (g.eliminate(targets, b)) return true
        }
      }
    }
  }
  return false
}

function xyWing (g: Grid): boolean {
  const { dom, rules } = g
  const count = rules.shape.count
  for (let pivot = 0; pivot < count; pivot++) {
    if (g.values[pivot] || pop(dom[pivot]) !== 2) continue
    const wings = rules.peers[pivot].filter(c => !g.values[c] && pop(dom[c]) === 2)
    for (const [w1, w2] of combinations(wings, 2)) {
      const [p, a, b] = [dom[pivot], dom[w1], dom[w2]]
      const z = a & b
      if (pop(z) !== 1 || (a | b) & ~(p | z) || pop(p & a) !== 1 || pop(p & b) !== 1) continue
      if ((p & a) === (p & b) || p & z) continue
      const targets = rules.peers[w1].filter(c => c !== pivot && rules.sees[w2 * count + c])
      if (g.eliminate(targets, z)) return true
    }
  }
  return false
}

const TECHNIQUES: [Level, (g: Grid) => boolean][] = [
  [1, g => pairs(g, 1)],
  [1, thermos],
  [1, g => sums(g, 1)],
  [1, sandwiches],
  [2, lockedCandidates],
  [2, g => nakedSubsets(g, 2)],
  [2, g => hiddenSubsets(g, 2)],
  [2, g => sums(g, 2)],
  [3, g => nakedSubsets(g, 3)],
  [3, g => hiddenSubsets(g, 3)],
  [3, g => fish(g, 2)],
  [3, xyWing],
  [3, g => fish(g, 3)]
]

export interface Solved { level: Level, solution: number[] }

/**
 * Solves with techniques up to `maxLevel`. Returns the hardest level used and
 * the solution, or null if those techniques are not enough (or it is invalid).
 */
export function solveLogically (rules: Rules, board: Cell[], maxLevel: Level = 3): Solved | null {
  const g = new Grid(rules, board)
  let level: Level = 1
  while (!g.solved) {
    if (g.broken) return null
    if (singles(g)) continue
    if (g.broken) return null
    const technique = TECHNIQUES.find(([lvl, run]) => lvl <= maxLevel && run(g))
    if (!technique) return null
    if (technique[0] > level) level = technique[0]
  }
  return isSolution(rules, g.values) ? { level, solution: g.values } : null
}

// ---------------------------------------------------------------------------
// Search (for random solutions, uniqueness and grading level 4)

/** Cheap deductions for the search: singles and every clue filter. */
function propagate (g: Grid) {
  while (!g.broken) {
    if (singles(g)) continue
    if (g.broken) return
    if (pairs(g, 1) || thermos(g) || sums(g, 1) || sums(g, 2) || sandwiches(g)) continue
    return
  }
}

/**
 * Counts solutions up to `limit`, copying the first into `out`. Returns -1 when
 * the search runs past `budget` nodes.
 */
export function countSolutions (rules: Rules, board: Cell[], limit = 2, randomize = false, out?: number[], budget = Infinity): number {
  const g = new Grid(rules, board)
  let count = 0
  let nodes = 0
  const search = (): boolean => {
    if (++nodes > budget) return true
    propagate(g)
    if (g.broken) return false
    let best = -1
    let bestPop = Infinity
    for (let i = 0; i < g.dom.length; i++) {
      if (g.values[i]) continue
      const p = pop(g.dom[i])
      if (p < bestPop) {
        best = i
        bestPop = p
      }
    }
    if (best < 0) {
      if (!isSolution(rules, g.values)) return false
      if (count++ === 0 && out) out.splice(0, out.length, ...g.values)
      return false
    }
    const digits = digitsOf(g.dom[best])
    if (randomize) shuffle(digits)
    const saved = [g.values.slice(), g.dom.slice()] as const
    for (const d of digits) {
      g.place(best, d)
      if (search()) return true
      if (count >= limit) return false
      g.values = saved[0].slice()
      g.dom = saved[1].slice()
      g.dead = false
    }
    return false
  }
  if (search()) return -1
  return count
}

export function hasUniqueSolution (rules: Rules, board: Cell[]): boolean {
  return countSolutions(rules, board, 2) === 1
}

/** Grades a puzzle: 1-3 by the techniques it needs, 4 if they are not enough, null if it has no single solution. */
export function ratePuzzle (rules: Rules, board: Cell[]): Level | null {
  const result = solveLogically(rules, board, 3)
  if (result) return result.level
  return hasUniqueSolution(rules, board) ? 4 : null
}

export { digitsOf, shuffle }
