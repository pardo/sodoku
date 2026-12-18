import { computed, reactive, ref } from 'vue'
import { DIFFICULTIES, ratePuzzle, type Difficulty, type Level, type Puzzle } from './sudoku'

export type Cell = number | null

/**
 * Indexes are column-major: index = col * 9 + row (kept for share-link compatibility).
 * Notes (pencil marks) are a 9-bit mask per cell: bit d-1 set means digit d is noted.
 */
export const colOf = (i: number) => Math.floor(i / 9)
export const rowOf = (i: number) => i % 9
export const boxOf = (i: number) => Math.floor(colOf(i) / 3) * 3 + Math.floor(rowOf(i) / 3)
export const indexAt = (row: number, col: number) => col * 9 + row
const bit = (digit: number) => 1 << (digit - 1)

function unitsOf (index: number): number[][] {
  const col = colOf(index)
  const row = rowOf(index)
  const colCells = Array.from({ length: 9 }, (_, r) => indexAt(r, col))
  const rowCells = Array.from({ length: 9 }, (_, c) => indexAt(row, c))
  const bc = col - (col % 3)
  const br = row - (row % 3)
  const boxCells = [0, 1, 2].flatMap(dc => [0, 1, 2].map(dr => indexAt(br + dr, bc + dc)))
  return [colCells, rowCells, boxCells]
}

const UNITS = Array.from({ length: 81 }, (_, i) => unitsOf(i))
/** Cells sharing a row, column or box with each cell. */
export const PEERS = UNITS.map((units, i) => new Set(units.flat().filter(p => p !== i)))

export const state = reactive({
  loading: true,
  board: [] as Cell[],
  editable: [] as boolean[],
  notes: [] as number[],
  /** The selected cell, which the number pad writes to. */
  selected: null as number | null,
  /** When on, the number pad toggles notes instead of setting numbers. */
  noteMode: false,
  /** Difficulty chosen for new games. */
  difficulty: loadDifficulty(),
  /** Grade of the current puzzle (null if it has no unique solution). */
  level: null as Level | null,
  /** A new puzzle is being generated. */
  generating: false,
  /** Selected cell of every other player in the room, keyed by peer id. */
  remoteSelected: {} as Record<string, number>
})

export function hasError (index: number): boolean {
  const number = state.board[index]
  if (number === null) return false
  return UNITS[index].some(unit => unit.filter(i => state.board[i] === number).length > 1)
}

export const isVictory = computed(() =>
  state.board.length === 81 &&
  !state.board.includes(null) &&
  state.board.every((_, i) => !hasError(i))
)

/** How many of each digit are on the board (index 1-9). */
export const digitCounts = computed(() => {
  const counts: number[] = Array(10).fill(0)
  for (const v of state.board) if (v) counts[v]++
  return counts
})

export const hasNote = (index: number, digit: number) => (state.notes[index] & bit(digit)) !== 0

function loadDifficulty (): Difficulty {
  const saved = localStorage.getItem('sodoku:difficulty')
  return saved && saved in DIFFICULTIES ? saved as Difficulty : 'medium'
}

/**
 * Changes made by this player, for multiplayer to forward. `state` means the whole
 * board was replaced (new game or reset); `cell` and `notes` are single moves.
 */
export type LocalChange =
  | { t: 'state' }
  | { t: 'cell', i: number, v: Cell }
  | { t: 'notes', i: number, m: number }

export const localChangeListeners = new Set<(change: LocalChange) => void>()
const emit = (change: LocalChange) => localChangeListeners.forEach(listener => listener(change))

/** Local actions, newest last; each holds the previous contents of every cell it changed. */
type Snapshot = { i: number, number: Cell, notes: number }
const undoStack: Snapshot[][] = []
export const undoCount = ref(0)

function pushUndo (cells: number[]) {
  undoStack.push(cells.map(i => ({ i, number: state.board[i], notes: state.notes[i] })))
  if (undoStack.length > 500) undoStack.shift()
  undoCount.value = undoStack.length
}

function clearUndo () {
  undoStack.length = 0
  undoCount.value = 0
}

/** The givens of the puzzle on the board, to tell a new puzzle from a reset. */
let currentPuzzle = ''

function setBoard (board: Cell[], editable: boolean[], notes?: number[], level?: Level | null) {
  state.board = board
  state.editable = editable
  state.notes = notes ?? board.map(() => 0)
  state.level = level !== undefined ? level : ratePuzzle(board.map((v, i) => (editable[i] ? null : v)))
  clearUndo()
  const puzzle = board.map((v, i) => (editable[i] ? '.' : v)).join('')
  if (puzzle !== currentPuzzle) {
    currentPuzzle = puzzle
    gameEvent({ t: 'newPuzzle' })
  }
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
      state.selected = null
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

/**
 * Moments the animations and sounds react to. `place` is a number put down here
 * or by a peer; `undo` is sent before the board changes, so the old digits can
 * still be found on screen; `newPuzzle` is a different puzzle (not a reset).
 */
export type GameEvent =
  | { t: 'place', i: number, d: number, remote: boolean }
  | { t: 'note', i: number, d: number, on: boolean }
  | { t: 'erase', i: number }
  | { t: 'undo', changes: { i: number, from: Cell, to: Cell }[] }
  | { t: 'newPuzzle' }

export const gameListeners = new Set<(event: GameEvent) => void>()
export const gameEvent = (event: GameEvent) => gameListeners.forEach(listener => listener(event))

export function setNumber (index: number, value: Cell, remote = false) {
  if (!state.editable[index] || state.board[index] === value) return
  state.board[index] = value
  if (!remote) emit({ t: 'cell', i: index, v: value })
}

export function setNotes (index: number, mask: number, remote = false) {
  mask &= 0x1ff
  if (!state.editable[index] || state.notes[index] === mask) return
  state.notes[index] = mask
  if (!remote) emit({ t: 'notes', i: index, m: mask })
}

/**
 * Number pad / keyboard input for the selected cell. In note mode it toggles the
 * note; otherwise it sets the number (or clears it if it is already that number).
 * Placing a number removes that digit from the notes of the cells it sees.
 */
export function input (digit: number, asNote = state.noteMode) {
  const i = state.selected
  if (i === null || !state.editable[i]) return
  if (asNote) {
    if (state.board[i] !== null) return
    pushUndo([i])
    setNotes(i, state.notes[i] ^ bit(digit))
    gameEvent({ t: 'note', i, d: digit, on: hasNote(i, digit) })
    return
  }
  if (state.board[i] === digit) {
    pushUndo([i])
    setNumber(i, null)
    return
  }
  const cleared = [...PEERS[i]].filter(p => state.editable[p] && hasNote(p, digit))
  pushUndo([i, ...cleared])
  setNumber(i, digit)
  gameEvent({ t: 'place', i, d: digit, remote: false })
  for (const p of cleared) setNotes(p, state.notes[p] & ~bit(digit))
}

/** Clears the selected cell's number, or its notes if it has no number. */
export function erase () {
  const i = state.selected
  if (i === null || !state.editable[i]) return
  if (state.board[i] === null && !state.notes[i]) return
  pushUndo([i])
  gameEvent({ t: 'erase', i })
  if (state.board[i] !== null) setNumber(i, null)
  else setNotes(i, 0)
}

export function undo () {
  const snapshots = undoStack.pop()
  undoCount.value = undoStack.length
  if (!snapshots) return
  gameEvent({
    t: 'undo',
    changes: snapshots.filter(({ i, number }) => state.board[i] !== number).map(({ i, number }) => ({ i, from: state.board[i], to: number }))
  })
  for (const { i, number, notes } of snapshots) {
    setNumber(i, number)
    setNotes(i, notes)
  }
  state.selected = snapshots[0].i
}

/** Moves the selection with the arrow keys. */
export function moveSelection (dRow: number, dCol: number) {
  const i = state.selected ?? indexAt(4, 4)
  state.selected = indexAt((rowOf(i) + dRow + 9) % 9, (colOf(i) + dCol + 9) % 9)
}

/**
 * Serialises the game into a compact string used by share links and multiplayer sync.
 * Per cell: optional `!` (given clue), the digit or `.`, then `(digits)` notes if any.
 * Older links used 8 positional slots padded with dots, e.g. `(1.3.....)`; both parse.
 */
export function serialize (): string {
  return state.board.map((v, i) => {
    const notes = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => hasNote(i, d)).join('')
    return (state.editable[i] ? '' : '!') + (v || '.') + (notes ? `(${notes})` : '')
  }).join('')
}

export function deserialize (str: string) {
  const board: Cell[] = []
  const editable: boolean[] = []
  const notes: number[] = []
  const chars = [...str]
  let c = chars.shift()
  while (c !== undefined) {
    const given = c === '!'
    if (given) c = chars.shift()
    const n = Number.parseInt(c ?? '')
    if (c !== '.' && !(n >= 1 && n <= 9)) throw new Error(`Invalid board state: ${str}`)
    board.push(c === '.' ? null : n)
    editable.push(!given)
    let mask = 0
    c = chars.shift()
    if (c === '(') {
      c = chars.shift()
      while (c !== ')' && c !== undefined) {
        const d = Number.parseInt(c)
        if (d >= 1 && d <= 9) mask |= bit(d)
        c = chars.shift()
      }
      c = chars.shift()
    }
    notes.push(mask)
  }
  if (board.length !== 81) throw new Error(`Invalid board state: ${str}`)
  setBoard(board, editable, notes)
}
