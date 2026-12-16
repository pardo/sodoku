import { computed, reactive } from 'vue'
import { DIFFICULTIES, ratePuzzle, type Difficulty, type Level, type Puzzle } from './sudoku'

export type Cell = number | null
/** Pencil marks for one cell: 8 slots around the centre number. */
export type Marks = Cell[]

const emptyMarks = (): Marks => Array(8).fill(null)

/** Indexes are column-major: index = col * 9 + row (kept for share-link compatibility). */
function peersOf (index: number): number[][] {
  const col = Math.floor(index / 9)
  const row = index % 9
  const colCells = Array.from({ length: 9 }, (_, r) => col * 9 + r)
  const rowCells = Array.from({ length: 9 }, (_, c) => c * 9 + row)
  const bc = col - (col % 3)
  const br = row - (row % 3)
  const blockCells = [0, 1, 2].flatMap(dc => [0, 1, 2].map(dr => (bc + dc) * 9 + br + dr))
  return [colCells, rowCells, blockCells]
}

const PEERS = Array.from({ length: 81 }, (_, i) => peersOf(i))

export const state = reactive({
  loading: true,
  board: [] as Cell[],
  editable: [] as boolean[],
  marks: [] as Marks[],
  /** Cell whose number picker is open. */
  pickerIndex: null as number | null,
  /** Difficulty chosen for new games. */
  difficulty: loadDifficulty(),
  /** Grade of the current puzzle (null if it has no unique solution). */
  level: null as Level | null,
  /** A new puzzle is being generated. */
  generating: false,
  hoveredIndex: 0,
  /** Hovered cell of every other player in the match, keyed by player id. */
  remoteHovered: {} as Record<string, number>
})

export function hasError (index: number): boolean {
  const number = state.board[index]
  if (number === null) return false
  return PEERS[index].some(unit => unit.filter(i => state.board[i] === number).length > 1)
}

export const isVictory = computed(() =>
  state.board.length === 81 &&
  !state.board.includes(null) &&
  state.board.every((_, i) => !hasError(i))
)

export const hoveredIndexes = computed(() =>
  [state.hoveredIndex, ...Object.values(state.remoteHovered)]
)

function loadDifficulty (): Difficulty {
  const saved = localStorage.getItem('sodoku:difficulty')
  return saved && saved in DIFFICULTIES ? saved as Difficulty : 'medium'
}

/**
 * Changes made by this player, for multiplayer to forward. `state` means the whole
 * board was replaced (new game or reset); `cell` and `mark` are single moves.
 */
export type LocalChange =
  | { t: 'state' }
  | { t: 'cell', i: number, v: Cell }
  | { t: 'mark', i: number, s: number, v: Cell }

export const localChangeListeners = new Set<(change: LocalChange) => void>()
const emit = (change: LocalChange) => localChangeListeners.forEach(listener => listener(change))

function setBoard (board: Cell[], editable: boolean[], marks?: Marks[], level?: Level | null) {
  state.board = board
  state.editable = editable
  state.marks = marks ?? board.map(emptyMarks)
  state.pickerIndex = null
  state.level = level !== undefined ? level : ratePuzzle(board.map((v, i) => (editable[i] ? null : v)))
}

let worker: Worker | null = null

/** Generates a puzzle of the chosen difficulty in a web worker, so the page stays responsive. */
export function newGame (difficulty: Difficulty = state.difficulty): Promise<void> {
  state.difficulty = difficulty
  localStorage.setItem('sodoku:difficulty', difficulty)
  state.generating = true
  worker ??= new Worker(new URL('./generator.worker.ts', import.meta.url), { type: 'module' })
  const w = worker
  return new Promise(resolve => {
    w.onmessage = (event: MessageEvent<Puzzle>) => {
      const { puzzle, level } = event.data
      setBoard(puzzle, puzzle.map(v => v === null), undefined, level)
      state.generating = false
      emit({ t: 'state' })
      resolve()
    }
    w.postMessage(difficulty)
  })
}

export function resetBoard () {
  setBoard(
    state.board.map((v, i) => (state.editable[i] ? null : v)),
    state.editable,
    undefined,
    state.level
  )
  emit({ t: 'state' })
}

export function setNumber (index: number, value: Cell, remote = false) {
  if (!state.editable[index]) return
  state.board[index] = value
  if (!remote) emit({ t: 'cell', i: index, v: value })
}

export function setMark (index: number, slot: number, value: Cell, remote = false) {
  if (!state.editable[index] || slot < 0 || slot > 7) return
  state.marks[index][slot] = value
  if (!remote) emit({ t: 'mark', i: index, s: slot, v: value })
}

/**
 * Serialises the game into a compact string used by share links and multiplayer sync.
 * Per cell: optional `!` (given clue), the digit or `.`, then `(xxxxxxxx)` pencil marks if any.
 */
export function serialize (): string {
  return state.board.map((v, i) => {
    const marks = '(' + state.marks[i].map(m => m || '.').join('') + ')'
    return (state.editable[i] ? '' : '!') + (v || '.') + (marks === '(........)' ? '' : marks)
  }).join('')
}

export function deserialize (str: string) {
  const board: Cell[] = []
  const editable: boolean[] = []
  const marks: Marks[] = []
  const chars = [...str]
  let c = chars.shift()
  while (c !== undefined) {
    const given = c === '!'
    if (given) c = chars.shift()
    const n = Number.parseInt(c ?? '')
    if (c !== '.' && !(n >= 1 && n <= 9)) throw new Error(`Invalid board state: ${str}`)
    board.push(c === '.' ? null : n)
    editable.push(!given)
    const cellMarks = emptyMarks()
    c = chars.shift()
    if (c === '(') {
      let slot = 0
      c = chars.shift()
      while (c !== ')' && c !== undefined) {
        if (c !== '.' && slot < 8) cellMarks[slot] = Number.parseInt(c)
        slot += 1
        c = chars.shift()
      }
      c = chars.shift()
    }
    marks.push(cellMarks)
  }
  if (board.length !== 81) throw new Error(`Invalid board state: ${str}`)
  setBoard(board, editable, marks)
}
