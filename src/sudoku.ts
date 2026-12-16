// Sudoku generator and solver.
// Based on Blagovest Dachev's port (2011) of David Bau's Python implementation:
// http://davidbau.com/archives/2006/09/04/sudoku_generator.html
//
// Internally cells hold 0-8 (or null when empty); the public API uses 1-9.

type Cell = number | null
type Board = Cell[]
interface Entry { pos: number, num: number }
interface Track { guesses: Entry[], count: number, board: Board }
interface Solution { state: Track[], answer: Board | null }

const BLOCK_START = [0, 3, 6, 27, 30, 33, 54, 57, 60]
const BLOCK_OFFSET = [0, 1, 2, 9, 10, 11, 18, 19, 20]

function makePuzzle (board: Board): Board {
  let puzzle: Entry[] = []
  const deduced: Board = Array(81).fill(null)
  const order = shuffleInPlace([...Array(81).keys()])
  for (const pos of order) {
    if (deduced[pos] == null) {
      puzzle.push({ pos, num: board[pos]! })
      deduced[pos] = board[pos]
      deduce(deduced)
    }
  }
  shuffleInPlace(puzzle)
  // Remove clues one by one, keeping only those required for a unique solution.
  for (let i = puzzle.length - 1; i >= 0; i--) {
    const entry = puzzle[i]
    puzzle = [...puzzle.slice(0, i), ...puzzle.slice(i + 1)]
    if (checkPuzzle(boardForEntries(puzzle), board) === -1) {
      puzzle.push(entry)
    }
  }
  return boardForEntries(puzzle)
}

function checkPuzzle (puzzle: Board, board: Board | null = null): number {
  const first = solveBoard(puzzle)
  if (first.answer == null) return -1
  if (board != null && !boardMatches(board, first.answer)) return -1
  const difficulty = first.state.length
  const second = solveNext(first.state)
  if (second.answer != null) return -1
  return difficulty
}

function solveBoard (original: Board): Solution {
  const board = [...original]
  const guesses = deduce(board)
  if (guesses == null) return { state: [], answer: board }
  return solveNext([{ guesses, count: 0, board }])
}

function solveNext (remembered: Track[]): Solution {
  while (remembered.length > 0) {
    const track = remembered.pop()!
    if (track.count >= track.guesses.length) continue
    remembered.push({ guesses: track.guesses, count: track.count + 1, board: track.board })
    const workspace = [...track.board]
    const guess = track.guesses[track.count]
    workspace[guess.pos] = guess.num
    const guesses = deduce(workspace)
    if (guesses === null) return { state: remembered, answer: workspace }
    remembered.push({ guesses, count: 0, board: workspace })
  }
  return { state: [], answer: null }
}

/**
 * Fills in every cell that can be deduced. Returns null when the board is
 * solved, an empty array on contradiction, or the best set of guesses to try.
 */
function deduce (board: Board): Entry[] | null {
  while (true) {
    let stuck = true
    let guess: Entry[] | null = null
    let count = 0
    // fill in any spots determined by direct conflicts
    let { allowed, needed } = figureBits(board)
    for (let pos = 0; pos < 81; pos++) {
      if (board[pos] !== null) continue
      const numbers = listBits(allowed[pos])
      if (numbers.length === 0) return []
      if (numbers.length === 1) {
        board[pos] = numbers[0]
        stuck = false
      } else if (stuck) {
        ({ guess, count } = pickBetter(guess, count, numbers.map(num => ({ pos, num }))))
      }
    }
    if (!stuck) ({ allowed, needed } = figureBits(board))
    // fill in any spots determined by elimination of other locations
    for (let axis = 0; axis < 3; axis++) {
      for (let x = 0; x < 9; x++) {
        for (const num of listBits(needed[axis * 9 + x])) {
          const bit = 1 << num
          const spots: number[] = []
          for (let y = 0; y < 9; y++) {
            const pos = positionFor(x, y, axis)
            if (allowed[pos] & bit) spots.push(pos)
          }
          if (spots.length === 0) return []
          if (spots.length === 1) {
            board[spots[0]] = num
            stuck = false
          } else if (stuck) {
            ({ guess, count } = pickBetter(guess, count, spots.map(pos => ({ pos, num }))))
          }
        }
      }
    }
    if (stuck) {
      if (guess != null) shuffleInPlace(guess)
      return guess
    }
  }
}

function figureBits (board: Board) {
  const needed: number[] = []
  const allowed = board.map(val => (val == null ? 511 : 0))
  for (let axis = 0; axis < 3; axis++) {
    for (let x = 0; x < 9; x++) {
      const bits = axisMissing(board, x, axis)
      needed.push(bits)
      for (let y = 0; y < 9; y++) {
        const pos = positionFor(x, y, axis)
        allowed[pos] &= bits
      }
    }
  }
  return { allowed, needed }
}

function positionFor (x: number, y: number, axis = 0): number {
  if (axis === 0) return x * 9 + y
  if (axis === 1) return y * 9 + x
  return BLOCK_START[x] + BLOCK_OFFSET[y]
}

function axisMissing (board: Board, x: number, axis: number): number {
  let bits = 0
  for (let y = 0; y < 9; y++) {
    const e = board[positionFor(x, y, axis)]
    if (e != null) bits |= 1 << e
  }
  return 511 ^ bits
}

function listBits (bits: number): number[] {
  const list: number[] = []
  for (let y = 0; y < 9; y++) {
    if ((bits & (1 << y)) !== 0) list.push(y)
  }
  return list
}

function pickBetter (best: Entry[] | null, count: number, candidate: Entry[]) {
  if (best == null || candidate.length < best.length) return { guess: candidate, count: 1 }
  if (candidate.length > best.length) return { guess: best, count }
  if (randomInt(count) === 0) return { guess: candidate, count: count + 1 }
  return { guess: best, count: count + 1 }
}

function boardForEntries (entries: Entry[]): Board {
  const board: Board = Array(81).fill(null)
  for (const { pos, num } of entries) board[pos] = num
  return board
}

function boardMatches (b1: Board, b2: Board): boolean {
  for (let i = 0; i < 81; i++) {
    if (b1[i] !== b2[i]) return false
  }
  return true
}

function randomInt (max: number): number {
  return Math.floor(Math.random() * (max + 1))
}

function shuffleInPlace<T> (array: T[]): T[] {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[array[i], array[j]] = [array[j], array[i]]
  }
  return array
}

/** Generates a new puzzle with a unique solution. Values are 1-9, null for empty cells. */
export function generatePuzzle (): { puzzle: (number | null)[], solution: number[] } {
  const solved = solveBoard(Array(81).fill(null)).answer!
  const puzzle = makePuzzle(solved)
  return {
    puzzle: puzzle.map(v => (v === null ? null : v + 1)),
    solution: solved.map(v => v! + 1)
  }
}
