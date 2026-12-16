// Sudoku generation and grading.
//
// Puzzles are graded by the techniques a human needs to solve them, using a
// candidate-based logical solver:
//   1 – singles (naked and hidden)
//   2 – locked candidates (pointing / claiming), naked and hidden pairs
//   3 – naked and hidden triples, X-wing, swordfish, XY-wing
//   4 – none of the above is enough (needs trial and error)
//
// A puzzle that the logical solver completes always has exactly one solution,
// since every deduction is sound. The generator relies on that: it only removes
// a clue if the puzzle stays solvable with the techniques allowed for the target
// difficulty.
//
// Boards are 81-cell arrays of 1-9, or null for empty cells. Rows and columns are
// treated alike, so either row-major or column-major order works.

export type Cell = number | null
export type Level = 1 | 2 | 3 | 4

export const DIFFICULTIES = {
  easy: { label: 'Easy', level: 1, minGivens: 36 },
  medium: { label: 'Medium', level: 1, minGivens: 0 },
  hard: { label: 'Hard', level: 2, minGivens: 0 },
  expert: { label: 'Expert', level: 3, minGivens: 0 }
} as const satisfies Record<string, { label: string, level: Level, minGivens: number }>

export type Difficulty = keyof typeof DIFFICULTIES

/** Human-readable grade for a puzzle, from its level and number of given clues. */
export function gradeLabel (level: Level, givens: number): string {
  if (level === 1) return givens >= DIFFICULTIES.easy.minGivens ? 'Easy' : 'Medium'
  return { 2: 'Hard', 3: 'Expert', 4: 'Diabolical' }[level]
}

// ---------------------------------------------------------------------------
// Geometry

const ROWS = range(9).map(r => range(9).map(c => r * 9 + c))
const COLS = range(9).map(c => range(9).map(r => r * 9 + c))
const BOXES = range(9).map(b => range(9).map(i =>
  (Math.floor(b / 3) * 3 + Math.floor(i / 3)) * 9 + (b % 3) * 3 + (i % 3)
))
const UNITS = [...ROWS, ...COLS, ...BOXES]
const ROW_OF = range(81).map(i => Math.floor(i / 9))
const COL_OF = range(81).map(i => i % 9)
const BOX_OF = range(81).map(i => Math.floor(ROW_OF[i] / 3) * 3 + Math.floor(COL_OF[i] / 3))
const PEERS = range(81).map(i => [...new Set([
  ...ROWS[ROW_OF[i]], ...COLS[COL_OF[i]], ...BOXES[BOX_OF[i]]
])].filter(p => p !== i))
const SEES = range(81).map(i => new Set(PEERS[i]))

const ALL = 0x1ff
const bit = (digit: number) => 1 << (digit - 1)

const POPCOUNT = range(512).map(m => {
  let n = 0
  for (let x = m; x; x &= x - 1) n++
  return n
})

function digitsOf (mask: number): number[] {
  const digits: number[] = []
  for (let d = 1; d <= 9; d++) if (mask & bit(d)) digits.push(d)
  return digits
}

function range (n: number): number[] {
  return [...Array(n).keys()]
}

function combinations<T> (items: T[], k: number): T[][] {
  if (k === 0) return [[]]
  const result: T[][] = []
  for (let i = 0; i <= items.length - k; i++) {
    for (const rest of combinations(items.slice(i + 1), k - 1)) result.push([items[i], ...rest])
  }
  return result
}

function shuffle<T> (array: T[]): T[] {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[array[i], array[j]] = [array[j], array[i]]
  }
  return array
}

// ---------------------------------------------------------------------------
// Logical solver

class Grid {
  values: number[]
  cands: number[]

  constructor (board: Cell[]) {
    this.values = board.map(v => v ?? 0)
    this.cands = this.values.map(v => (v ? 0 : ALL))
    this.values.forEach((v, i) => {
      if (v) for (const p of PEERS[i]) this.cands[p] &= ~bit(v)
    })
  }

  place (cell: number, digit: number) {
    this.values[cell] = digit
    this.cands[cell] = 0
    for (const p of PEERS[cell]) this.cands[p] &= ~bit(digit)
  }

  /** Removes `mask` from the candidates of `cells`; returns whether anything changed. */
  eliminate (cells: Iterable<number>, mask: number): boolean {
    let changed = false
    for (const c of cells) {
      if (this.cands[c] & mask) {
        this.cands[c] &= ~mask
        changed = true
      }
    }
    return changed
  }

  get solved () { return this.values.every(v => v) }
  get broken () { return this.values.some((v, i) => !v && !this.cands[i]) }
}

function singles (g: Grid): boolean {
  let progress = false
  for (let i = 0; i < 81; i++) {
    if (!g.values[i] && POPCOUNT[g.cands[i]] === 1) {
      g.place(i, digitsOf(g.cands[i])[0])
      progress = true
    }
  }
  for (const unit of UNITS) {
    for (let d = 1; d <= 9; d++) {
      const spots = unit.filter(c => g.cands[c] & bit(d))
      if (spots.length === 1 && !g.values[spots[0]]) {
        g.place(spots[0], d)
        progress = true
      }
    }
  }
  return progress
}

/** Pointing and claiming: a digit confined to one box-line intersection. */
function lockedCandidates (g: Grid): boolean {
  for (let d = 1; d <= 9; d++) {
    const b = bit(d)
    for (const box of BOXES) {
      const spots = box.filter(c => g.cands[c] & b)
      if (spots.length < 2) continue
      for (const [of, lines] of [[ROW_OF, ROWS], [COL_OF, COLS]] as const) {
        if (spots.every(c => of[c] === of[spots[0]])) {
          const others = lines[of[spots[0]]].filter(c => !box.includes(c))
          if (g.eliminate(others, b)) return true
        }
      }
    }
    for (const line of [...ROWS, ...COLS]) {
      const spots = line.filter(c => g.cands[c] & b)
      if (spots.length < 2) continue
      if (spots.every(c => BOX_OF[c] === BOX_OF[spots[0]])) {
        const others = BOXES[BOX_OF[spots[0]]].filter(c => !line.includes(c))
        if (g.eliminate(others, b)) return true
      }
    }
  }
  return false
}

function nakedSubsets (g: Grid, size: number): boolean {
  for (const unit of UNITS) {
    const open = unit.filter(c => !g.values[c] && POPCOUNT[g.cands[c]] <= size)
    for (const combo of combinations(open, size)) {
      const mask = combo.reduce((m, c) => m | g.cands[c], 0)
      if (POPCOUNT[mask] !== size) continue
      if (g.eliminate(unit.filter(c => !combo.includes(c)), mask)) return true
    }
  }
  return false
}

function hiddenSubsets (g: Grid, size: number): boolean {
  for (const unit of UNITS) {
    const digits = range(9).map(i => i + 1).filter(d => {
      const n = unit.filter(c => g.cands[c] & bit(d)).length
      return n >= 2 && n <= size
    })
    for (const combo of combinations(digits, size)) {
      const mask = combo.reduce((m, d) => m | bit(d), 0)
      const cells = unit.filter(c => g.cands[c] & mask)
      if (cells.length !== size) continue
      if (g.eliminate(cells, ALL & ~mask)) return true
    }
  }
  return false
}

/** X-wing (size 2) and swordfish (size 3), in rows and columns. */
function fish (g: Grid, size: number): boolean {
  for (let d = 1; d <= 9; d++) {
    const b = bit(d)
    for (const [bases, covers, crossOf] of [[ROWS, COLS, COL_OF], [COLS, ROWS, ROW_OF]] as const) {
      const lines = bases
        .map(line => ({ line, cross: [...new Set(line.filter(c => g.cands[c] & b).map(c => crossOf[c]))] }))
        .filter(({ cross }) => cross.length >= 2 && cross.length <= size)
      for (const combo of combinations(lines, size)) {
        const cross = new Set(combo.flatMap(l => l.cross))
        if (cross.size !== size) continue
        const inBase = new Set(combo.flatMap(l => l.line))
        const targets = [...cross].flatMap(x => covers[x]).filter(c => !inBase.has(c))
        if (g.eliminate(targets, b)) return true
      }
    }
  }
  return false
}

function xyWing (g: Grid): boolean {
  const bivalue = range(81).filter(c => POPCOUNT[g.cands[c]] === 2)
  for (const pivot of bivalue) {
    const wings = PEERS[pivot].filter(c => POPCOUNT[g.cands[c]] === 2)
    for (const [w1, w2] of combinations(wings, 2)) {
      const [p, a, b] = [g.cands[pivot], g.cands[w1], g.cands[w2]]
      const z = a & b
      if (POPCOUNT[z] !== 1 || (a | b) & ~(p | z) || POPCOUNT[p & a] !== 1 || POPCOUNT[p & b] !== 1) continue
      if ((p & a) === (p & b) || p & z) continue
      const targets = PEERS[w1].filter(c => c !== pivot && SEES[w2].has(c))
      if (g.eliminate(targets, z)) return true
    }
  }
  return false
}

const TECHNIQUES: [Level, (g: Grid) => boolean][] = [
  [2, lockedCandidates],
  [2, g => nakedSubsets(g, 2)],
  [2, g => hiddenSubsets(g, 2)],
  [3, g => nakedSubsets(g, 3)],
  [3, g => hiddenSubsets(g, 3)],
  [3, g => fish(g, 2)],
  [3, xyWing],
  [3, g => fish(g, 3)]
]

/**
 * Solves using techniques up to `maxLevel`. Returns the hardest level used, or
 * null if the techniques are not enough (or the puzzle is invalid).
 */
export function solveLogically (board: Cell[], maxLevel: Level = 3): { level: Level, solution: number[] } | null {
  const g = new Grid(board)
  let level: Level = 1
  while (!g.solved) {
    if (g.broken) return null
    if (singles(g)) continue
    const technique = TECHNIQUES.find(([lvl, run]) => lvl <= maxLevel && run(g))
    if (!technique) return null
    if (technique[0] > level) level = technique[0]
  }
  return valid(g.values) ? { level, solution: g.values } : null
}

function valid (values: number[]): boolean {
  return UNITS.every(unit => unit.reduce((m, c) => m | bit(values[c]), 0) === ALL)
}

// ---------------------------------------------------------------------------
// Backtracking (used for random solutions and for grading level 4)

/** Counts solutions up to `limit`, filling `out` with the first one found. */
function countSolutions (board: Cell[], limit = 2, randomize = false, out?: number[]): number {
  const g = new Grid(board)
  if (g.broken) return 0
  let count = 0
  const search = (): void => {
    let best = -1
    for (let i = 0; i < 81; i++) {
      if (!g.values[i] && (best < 0 || POPCOUNT[g.cands[i]] < POPCOUNT[g.cands[best]])) best = i
    }
    if (best < 0) {
      if (count++ === 0 && out) out.splice(0, 81, ...g.values)
      return
    }
    const digits = digitsOf(g.cands[best])
    if (randomize) shuffle(digits)
    const saved = [g.values.slice(), g.cands.slice()] as const
    for (const d of digits) {
      g.place(best, d)
      if (!g.broken) search()
      if (count >= limit) return
      g.values = saved[0].slice()
      g.cands = saved[1].slice()
    }
  }
  search()
  return count
}

export function hasUniqueSolution (board: Cell[]): boolean {
  return countSolutions(board, 2) === 1
}

/** Grades a puzzle: 1-3 by required technique, 4 if they are not enough, null if not uniquely solvable. */
export function ratePuzzle (board: Cell[]): Level | null {
  const result = solveLogically(board, 3)
  if (result) return result.level
  return hasUniqueSolution(board) ? 4 : null
}

// ---------------------------------------------------------------------------
// Generation

function randomSolution (): number[] {
  const out: number[] = []
  countSolutions(Array(81).fill(null), 1, true, out)
  return out
}

/** Removes clues in symmetric pairs while the puzzle stays solvable with `maxLevel` techniques. */
function carve (solution: number[], maxLevel: Level, minGivens: number): Cell[] {
  const puzzle: Cell[] = [...solution]
  let givens = 81
  for (const i of shuffle(range(41))) {
    const pair = i === 40 ? [40] : [i, 80 - i]
    if (givens - pair.length < minGivens) continue
    for (const c of pair) puzzle[c] = null
    if (solveLogically(puzzle, maxLevel)) {
      givens -= pair.length
    } else {
      for (const c of pair) puzzle[c] = solution[c]
    }
  }
  return puzzle
}

export interface Puzzle { puzzle: Cell[], solution: number[], level: Level }

/**
 * Generates a puzzle of the given difficulty with a unique solution. Tries until
 * the puzzle actually needs the target level's techniques, then falls back to
 * the hardest one found.
 */
export function generatePuzzle (difficulty: Difficulty = 'medium', attempts = 200): Puzzle {
  const { level: target, minGivens } = DIFFICULTIES[difficulty]
  let best: Puzzle | null = null
  for (let n = 0; n < attempts; n++) {
    const solution = randomSolution()
    const puzzle = carve(solution, target, minGivens)
    const level = solveLogically(puzzle, target)!.level
    if (level === target) return { puzzle, solution, level }
    if (!best || level > best.level) best = { puzzle, solution, level }
  }
  return best!
}
