import { computed, reactive, ref, shallowRef } from 'vue'
import { decodeGame, encodeGame, type Game } from './engine/format'
import { DIFFICULTIES, gradeOf, isDifficulty, type Difficulty, type Grade, type Puzzle } from './engine/generate'
import { compile, violations, type Cell, type Def, type Rules } from './engine/rules'
import { at } from './engine/shape'
import { ratePuzzle } from './engine/solver'
import { VARIANTS, isVariant, type VariantId } from './engine/variants'

export type { Cell }

/**
 * Cells are numbered row by row over the puzzle's canvas (see engine/shape.ts).
 * Notes (pencil marks) are a mask per cell: bit d-1 set means digit d is noted.
 */
const bit = (digit: number) => 1 << (digit - 1)

/** The rules of the puzzle on the board. Not deeply reactive: it is replaced whole. */
export const rules = shallowRef<Rules>(compile({ variant: 'classic', clues: [] }))

export const state = reactive({
  loading: true,
  board: [] as Cell[],
  editable: [] as boolean[],
  notes: [] as number[],
  /** The selected cell, which the number pad writes to. */
  selected: null as number | null,
  /** When on, the number pad toggles notes instead of setting numbers. */
  noteMode: false,
  /** Variant and difficulty chosen for new games. */
  variant: load('sodoku:variant', isVariant, 'classic' as VariantId),
  difficulty: load('sodoku:difficulty', isDifficulty, 'medium' as Difficulty),
  /** Grade of the current puzzle (null if it has no single solution). */
  grade: null as Grade | null,
  /** A new puzzle is being generated. */
  generating: false,
  /** Selected cell of every other player in the room, keyed by peer id. */
  remoteSelected: {} as Record<string, number>
})

function load<T> (key: string, valid: (v: unknown) => v is T, fallback: T): T {
  const saved = localStorage.getItem(key)
  return valid(saved) ? saved : fallback
}

/** Difficulties a variant can reach (small grids top out early). */
export function difficultiesFor (variant: VariantId): Difficulty[] {
  return (Object.keys(DIFFICULTIES) as Difficulty[]).filter(d => DIFFICULTIES[d].level <= VARIANTS[variant].maxLevel)
}

/** Cells that break a rule: repeats, and clues that can no longer be met. */
export const errors = computed(() => violations(rules.value, state.board))
export const hasError = (index: number) => errors.value.has(index)

export const isVictory = computed(() =>
  state.board.length === rules.value.shape.count &&
  !state.board.includes(null) &&
  errors.value.size === 0
)

/** How many of each digit are on the board (index 1…size). */
export const digitCounts = computed(() => {
  const counts: number[] = Array(rules.value.size + 1).fill(0)
  for (const v of state.board) if (v) counts[v]++
  return counts
})

/** How many times each digit appears in a solved board. */
export const digitTotal = computed(() => rules.value.shape.count / rules.value.size)

export const hasNote = (index: number, digit: number) => (state.notes[index] & bit(digit)) !== 0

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

/** The puzzle on the board (rules and givens), to tell a new puzzle from a reset. */
let currentPuzzle = ''

function setGame (game: Game) {
  const sameRules = encodeGame({ ...game, grade: null, board: [], editable: [], notes: [] }) ===
    encodeGame({ def: rules.value.def, grade: null, board: [], editable: [], notes: [] })
  if (!sameRules) {
    rules.value = compile(game.def)
    state.selected = null
  }
  // New games follow the variant on screen (a shared link may bring another one).
  if (state.variant !== game.def.variant) {
    state.variant = game.def.variant
    const allowed = difficultiesFor(state.variant)
    if (!allowed.includes(state.difficulty)) state.difficulty = allowed[allowed.length - 1]
  }
  state.board = game.board
  state.editable = game.editable
  state.notes = game.notes.length ? game.notes : game.board.map(() => 0)
  state.grade = game.grade ?? rateGrade(game.def, game.board, game.editable)
  clearUndo()
  const puzzle = encodeGame({ def: game.def, grade: null, board: game.board.map((v, i) => (game.editable[i] ? null : v)), editable: game.editable, notes: [] })
  if (puzzle !== currentPuzzle) {
    currentPuzzle = puzzle
    gameEvent({ t: 'newPuzzle' })
  }
}

/** Grades a puzzle that came without one (old links). */
function rateGrade (def: Def, board: Cell[], editable: boolean[]): Grade | null {
  const givens = board.map((v, i) => (editable[i] ? null : v))
  const level = ratePuzzle(compile(def), givens)
  if (!level) return null
  return gradeOf(level, givens.filter(v => v !== null).length >= givens.length * 0.44)
}

let worker: Worker | null = null
let request = 0

/** Generates a puzzle in a web worker, so the page stays responsive. */
export function newGame (difficulty: Difficulty = state.difficulty, variant: VariantId = state.variant): Promise<void> {
  const allowed = difficultiesFor(variant)
  if (!allowed.includes(difficulty)) difficulty = allowed[allowed.length - 1]
  state.variant = variant
  state.difficulty = difficulty
  localStorage.setItem('sodoku:variant', variant)
  localStorage.setItem('sodoku:difficulty', difficulty)
  state.generating = true
  worker ??= new Worker(new URL('./generator.worker.ts', import.meta.url), { type: 'module' })
  const w = worker
  const id = ++request
  return new Promise(resolve => {
    w.onmessage = (event: MessageEvent<{ id: number, puzzle: Puzzle }>) => {
      // Only the latest request counts.
      if (event.data.id !== request) return
      const { def, puzzle, grade } = event.data.puzzle
      setGame({ def, grade, board: puzzle, editable: puzzle.map(v => v === null), notes: [] })
      state.selected = null
      state.generating = false
      emit({ t: 'state' })
      resolve()
    }
    w.postMessage({ id, variant, difficulty })
  })
}

export function resetBoard () {
  setGame({
    def: rules.value.def,
    grade: state.grade,
    board: state.board.map((v, i) => (state.editable[i] ? null : v)),
    editable: state.editable,
    notes: []
  })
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
  mask &= rules.value.all
  if (!state.editable[index] || state.notes[index] === mask) return
  state.notes[index] = mask
  if (!remote) emit({ t: 'notes', i: index, m: mask })
}

/**
 * Number pad / keyboard input for the selected cell. In note mode it toggles the
 * note; otherwise it sets the number (or clears it if it is already that number).
 * Placing a number removes that digit from the notes of every cell that can
 * never hold the same digit.
 */
export function input (digit: number, asNote = state.noteMode) {
  const i = state.selected
  if (i === null || !state.editable[i] || digit < 1 || digit > rules.value.size) return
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
  const cleared = rules.value.peers[i].filter(p => state.editable[p] && hasNote(p, digit))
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

/** Moves the selection with the arrow keys, skipping the gaps of a Samurai and wrapping round. */
export function moveSelection (dRow: number, dCol: number) {
  const shape = rules.value.shape
  const start = state.selected ?? at(shape, Math.floor(shape.rows / 2), Math.floor(shape.cols / 2))
  let r = shape.row[start]
  let c = shape.col[start]
  for (let step = 0; step < shape.rows * shape.cols; step++) {
    r = (r + dRow + shape.rows) % shape.rows
    c = (c + dCol + shape.cols) % shape.cols
    const next = at(shape, r, c)
    if (next >= 0) {
      state.selected = next
      return
    }
  }
}

/** The game as text, for share links and multiplayer sync (see engine/format.ts). */
export function serialize (): string {
  return encodeGame({ def: rules.value.def, grade: state.grade, board: state.board, editable: state.editable, notes: state.notes })
}

export function deserialize (text: string) {
  setGame(decodeGame(text))
}
