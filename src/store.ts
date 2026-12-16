import { computed, reactive } from 'vue'
import { generatePuzzle } from './sudoku'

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

function setBoard (board: Cell[], editable: boolean[], marks?: Marks[]) {
  state.board = board
  state.editable = editable
  state.marks = marks ?? board.map(emptyMarks)
  state.pickerIndex = null
}

export function newGame () {
  const { puzzle } = generatePuzzle()
  setBoard(puzzle, puzzle.map(v => v === null))
}

export function resetBoard () {
  setBoard(
    state.board.map((v, i) => (state.editable[i] ? null : v)),
    state.editable
  )
}

export function setNumber (index: number, value: Cell) {
  state.board[index] = value
}

export function setMark (index: number, slot: number, value: Cell) {
  state.marks[index][slot] = value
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
