// Puzzle generation for every variant:
//
//   1. a random solution that meets the variant's own rules (jigsaw first gets
//      random regions);
//   2. every clue that solution supports (cages, thermometers, dots…);
//   3. carving: givens, then clues, are taken away one at a time (givens in
//      symmetric pairs), keeping each removal only if the logical solver can
//      still finish with the techniques of the target level. Since the solver
//      only makes sound deductions, the result always has exactly one solution.
//
// It retries until a puzzle actually needs the target level, within a time
// budget, and otherwise returns the hardest one it found.

import { compile, type Cell, type Clue, type Def, type Level, type Rules } from './rules'
import { neighbours, randomRegions } from './shape'
import { nonConsecutiveSolution } from './seeds'
import { countSolutions, shuffle, solveLogically } from './solver'
import { VARIANTS, type Variant, type VariantId } from './variants'

export const DIFFICULTIES = {
  easy: { label: 'Easy', level: 1 },
  medium: { label: 'Medium', level: 1 },
  hard: { label: 'Hard', level: 2 },
  expert: { label: 'Expert', level: 3 }
} as const satisfies Record<string, { label: string, level: Level }>

export type Difficulty = keyof typeof DIFFICULTIES
export type Grade = Difficulty | 'diabolical'

export const GRADES: Record<Grade, string> = {
  easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert', diabolical: 'Diabolical'
}

export const isDifficulty = (d: unknown): d is Difficulty => typeof d === 'string' && d in DIFFICULTIES

/** The grade of a puzzle that needs `level`; easy puzzles are level 1 with extra givens. */
export function gradeOf (level: Level, easy: boolean): Grade {
  if (level === 1) return easy ? 'easy' : 'medium'
  return level === 2 ? 'hard' : level === 3 ? 'expert' : 'diabolical'
}

/** Share of the cells kept as givens on Easy (36 of 81 for a classic). */
const EASY_GIVENS = 0.44
/** On Easy, clue variants keep at least this share of their clues, and a few givens. */
const EASY_CLUES = 0.5
const EASY_CLUE_GIVENS = 0.12

export interface Puzzle {
  def: Def
  puzzle: Cell[]
  solution: number[]
  level: Level
  grade: Grade
}

export interface Options {
  /** Milliseconds to spend looking for the target level (defaults to the variant's). */
  budget?: number
  random?: () => number
}

export function generate (id: VariantId, difficulty: Difficulty = 'medium', options: Options = {}): Puzzle {
  const variant = VARIANTS[id]
  const random = options.random ?? Math.random
  const target = Math.min(DIFFICULTIES[difficulty].level, variant.maxLevel) as Level
  const deadline = Date.now() + (options.budget ?? variant.budget)
  let best: Puzzle | null = null
  for (let n = 0; n < 500; n++) {
    // Once there is a puzzle to fall back on, a slow attempt is cut short at the deadline.
    const puzzle = attempt(variant, difficulty, target, random, best ? deadline : Infinity)
    if (puzzle) {
      if (puzzle.level === target) return puzzle
      if (!best || puzzle.level > best.level) best = puzzle
    }
    if (best && Date.now() > deadline) break
  }
  if (!best) throw new Error(`Could not generate a ${variant.name} puzzle`)
  return best
}

function attempt (variant: Variant, difficulty: Difficulty, target: Level, random: () => number, stopAt: number): Puzzle | null {
  const base: Def = { variant: variant.id, clues: [] }
  if (variant.shape === 'jigsaw') base.regions = randomRegions(9, 300, random)
  const rules = compile(base)
  let solution: number[] = Array(rules.shape.count).fill(0)
  if (variant.nonConsecutive) {
    solution = nonConsecutiveSolution(random)
  } else {
    // Some jigsaw layouts have no solution at all: give up on them quickly.
    const found = countSolutions(rules, Array(rules.shape.count).fill(null), 1, true, solution, 4000)
    if (found !== 1) return null
  }

  const clues = makeClues(variant, rules, solution, difficulty, random)
  const easy = difficulty === 'easy'
  const hasClues = Boolean(variant.clues)
  const minGivens = Math.round(rules.shape.count * (easy ? (hasClues ? EASY_CLUE_GIVENS : EASY_GIVENS) : 0))
  const minClues = easy ? Math.ceil(clues.length * EASY_CLUES) : 0

  const board: Cell[] = solution.slice()
  let def: Def = { ...base, clues }
  let current = compile(def)
  const solvable = () => solveLogically(current, board, target) !== null
  if (!solvable()) return null

  // Givens, in pairs mirrored through the centre.
  const count = rules.shape.count
  let givens = count
  for (const i of shuffle([...Array(Math.ceil(count / 2)).keys()], random)) {
    const pair = i === count - 1 - i ? [i] : [i, count - 1 - i]
    if (givens - pair.length < minGivens) continue
    if (Date.now() > stopAt) return null
    for (const c of pair) board[c] = null
    if (solvable()) givens -= pair.length
    else for (const c of pair) board[c] = solution[c]
  }

  // Then the clues themselves (a killer keeps all its cages).
  if (variant.clues && variant.clues !== 'killer') {
    let kept = clues.slice()
    for (const clue of shuffle(clues.slice(), random)) {
      if (kept.length - 1 < minClues) break
      if (Date.now() > stopAt) return null
      const without = kept.filter(c => c !== clue)
      const next: Def = { ...base, clues: without }
      const before = current
      current = compile(next)
      if (solvable()) {
        kept = without
        def = next
      } else {
        current = before
      }
    }
  }

  const result = solveLogically(current, board, target)
  if (!result) return null
  return { def, puzzle: board, solution, level: result.level, grade: gradeOf(result.level, difficulty === 'easy') }
}

// ---------------------------------------------------------------------------
// Clues read off a solution

function makeClues (variant: Variant, rules: Rules, s: number[], difficulty: Difficulty, random: () => number): Clue[] {
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)]
  const { shape } = rules
  const near = neighbours(shape)
  const around = neighbours(shape, true)
  const adjacent = () => near.flatMap((list, i) => list.filter(j => j > i).map(j => [i, j] as const))

  switch (variant.clues) {
    case 'killer': {
      const sizes = { easy: [2, 2, 2, 3, 3], medium: [2, 3, 3, 4], hard: [2, 3, 4, 4, 5], expert: [3, 4, 4, 5, 5] }[difficulty]
      const cageOf = Array(shape.count).fill(-1)
      const cages: number[][] = []
      for (const start of shuffle([...Array(shape.count).keys()], random)) {
        if (cageOf[start] >= 0) continue
        const cells = [start]
        const used = new Set([s[start]])
        const size = pick(sizes)
        cageOf[start] = cages.length
        while (cells.length < size) {
          const frontier = [...new Set(cells.flatMap(c => near[c]))].filter(n => cageOf[n] < 0 && !used.has(s[n]))
          if (!frontier.length) break
          const next = pick(frontier)
          cells.push(next)
          used.add(s[next])
          cageOf[next] = cages.length
        }
        cages.push(cells)
      }
      // Fold lone cells into a neighbouring cage where their digit fits.
      for (const [k, cells] of cages.entries()) {
        if (cells.length !== 1) continue
        const c = cells[0]
        const host = shuffle(near[c].map(n => cageOf[n]), random)
          .find(h => h !== k && cages[h].length > 0 && cages[h].length < 5 && !cages[h].some(x => s[x] === s[c]))
        if (host === undefined) continue
        cages[host].push(c)
        cageOf[c] = host
        cages[k] = []
      }
      return cages.filter(cells => cells.length).map(cells => ({ t: 'cage', cells, sum: cells.reduce((t, c) => t + s[c], 0) }))
    }

    case 'thermo': {
      const used = new Set<number>()
      const clues: Clue[] = []
      for (let tries = 0; tries < 600 && clues.length < 14; tries++) {
        const start = Math.floor(random() * shape.count)
        if (used.has(start) || s[start] > 6) continue
        const path = [start]
        while (path.length < 7) {
          const last = path[path.length - 1]
          const next = around[last].filter(n => !used.has(n) && !path.includes(n) && s[n] > s[last])
          if (!next.length) break
          // Small steps make longer thermometers.
          next.sort((a, b) => s[a] - s[b])
          path.push(next[Math.floor(random() * Math.min(2, next.length))])
        }
        if (path.length < 3) continue
        path.forEach(c => used.add(c))
        clues.push({ t: 'thermo', cells: path })
      }
      return clues
    }

    case 'arrow': {
      const used = new Set<number>()
      const clues: Clue[] = []
      for (let tries = 0; tries < 1500 && clues.length < 12; tries++) {
        const circle = Math.floor(random() * shape.count)
        if (used.has(circle) || s[circle] < 3) continue
        const path = [circle]
        let total = 0
        while (total < s[circle] && path.length <= 4) {
          const next = around[path[path.length - 1]].filter(n => !used.has(n) && !path.includes(n) && total + s[n] <= s[circle])
          if (!next.length) break
          const n = pick(next)
          path.push(n)
          total += s[n]
        }
        if (total !== s[circle] || path.length < 3) continue
        path.forEach(c => used.add(c))
        clues.push({ t: 'arrow', cells: path })
      }
      return clues
    }

    case 'sandwich':
      return Array.from({ length: shape.size * 2 }, (_, line) => {
        const cells = line < shape.size ? shape.grids[0].rows[line] : shape.grids[0].cols[line - shape.size]
        const values = cells.map(c => s[c])
        const a = values.indexOf(1)
        const b = values.indexOf(shape.size)
        const sum = values.slice(Math.min(a, b) + 1, Math.max(a, b)).reduce((t, v) => t + v, 0)
        return { t: 'sandwich', line, sum }
      })

    case 'kropki':
      return adjacent().flatMap(([a, b]): Clue[] => {
        const [x, y] = [s[a], s[b]]
        const white = Math.abs(x - y) === 1
        const black = x === 2 * y || y === 2 * x
        if (!white && !black) return []
        return [{ t: 'kropki', a, b, black: white && black ? random() < 0.5 : black }]
      })

    case 'xv':
      return adjacent().flatMap(([a, b]): Clue[] => {
        const t = s[a] + s[b]
        return t === 10 || t === 5 ? [{ t: 'xv', a, b, x: t === 10 }] : []
      })

    case 'greater':
      return adjacent()
        .filter(([a, b]) => shape.region[a] === shape.region[b])
        .map(([a, b]): Clue => (s[a] > s[b] ? { t: 'gt', a, b } : { t: 'gt', a: b, b: a }))

    case 'little': {
      const clues: Clue[] = []
      const n = shape.size
      for (const dc of [1, -1]) {
        for (let k = 0; k < 2 * n - 1; k++) {
          // Diagonals start on the top row, or on the left (or right) edge.
          const [r0, c0] = k < n ? [0, dc === 1 ? k : n - 1 - k] : [k - n + 1, dc === 1 ? 0 : n - 1]
          const cells: number[] = []
          for (let r = r0, c = c0; r < n && c >= 0 && c < n; r++, c += dc) cells.push(r * n + c)
          if (cells.length < 2) continue
          if (random() < 0.5) cells.reverse()
          clues.push({ t: 'little', cells, sum: cells.reduce((t, c) => t + s[c], 0) })
        }
      }
      return clues
    }

    case 'parity':
      return s.map((v, cell) => ({ t: 'parity', cell, even: v % 2 === 0 }))

    default:
      return []
  }
}
