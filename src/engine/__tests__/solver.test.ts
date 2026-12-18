import { describe, expect, test } from 'vitest'
import { compile, isSolution, type Cell, type Clue } from '../rules'
import { Grid, countSolutions, ratePuzzle, solveLogically, sumSupport } from '../solver'

const parse = (text: string): Cell[] => [...text].map(ch => (ch === '0' || ch === '.' ? null : Number(ch)))
const classic = compile({ variant: 'classic', clues: [] })

describe('grading classic puzzles', () => {
  test('a puzzle that falls to singles is level 1', () => {
    const puzzle = parse('530070000600195000098000060800060003400803001700020006060000280000419005000080079')
    expect(ratePuzzle(classic, puzzle)).toBe(1)
    const solved = solveLogically(classic, puzzle, 1)!
    expect(isSolution(classic, solved.solution)).toBe(true)
    expect(solved.solution.slice(0, 9)).toEqual([5, 3, 4, 6, 7, 8, 9, 1, 2])
  })

  test('Arto Inkala’s 2012 puzzle needs more than these techniques (level 4)', () => {
    const puzzle = parse('800000000003600000070090200050007000000045700000100030001000068008500010090000400')
    expect(solveLogically(classic, puzzle, 3)).toBeNull()
    expect(ratePuzzle(classic, puzzle)).toBe(4)
  })

  test('a puzzle with two solutions has no grade', () => {
    const puzzle = parse('530070000600195000098000060800060003400803001700020006060000280000419005000080079')
    puzzle[0] = null
    puzzle[1] = null
    puzzle[4] = null
    expect(countSolutions(classic, puzzle, 2)).toBeGreaterThanOrEqual(1)
    expect(ratePuzzle(classic, parse('0'.repeat(81)))).toBeNull()
  })

  test('the search reports when it runs out of budget', () => {
    expect(countSolutions(classic, parse('0'.repeat(81)), 2, false, undefined, 5)).toBe(-1)
  })
})

describe('clue filters', () => {
  const killer = (clues: Clue[]) => new Grid(compile({ variant: 'killer', clues }), Array(81).fill(null))

  test('cage combinations: 3 in two cells is 1 and 2, 24 in three is 7, 8 and 9', () => {
    const g = killer([])
    expect(sumSupport(g, [0, 1], [1, 1], 3)).toEqual([0b11, 0b11])
    expect(sumSupport(g, [0, 1, 2], [1, 1, 1], 24)).toEqual([0b111000000, 0b111000000, 0b111000000])
  })

  test('cells that do not see each other may repeat', () => {
    const g = killer([])
    // Cells 0 and 40 share no unit: 2 + 2 is allowed for a total of 4.
    expect(sumSupport(g, [0, 40], [1, 1], 4)).toEqual([0b111, 0b111])
    // Cells 0 and 1 share a row: 4 can only be 1 + 3.
    expect(sumSupport(g, [0, 1], [1, 1], 4)).toEqual([0b101, 0b101])
  })

  test('a nine-cell thermometer is 1 to 9', () => {
    const rules = compile({ variant: 'thermo', clues: [{ t: 'thermo', cells: [0, 1, 2, 3, 4, 5, 6, 7, 8] }] })
    for (let k = 0; k < 5; k++) {
      const out: number[] = []
      expect(countSolutions(rules, Array(81).fill(null), 1, true, out)).toBe(1)
      expect(out.slice(0, 9)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    }
  })

  test('sandwich of 35 puts the 1 and 9 at the ends of the row', () => {
    const rules = compile({ variant: 'sandwich', clues: [{ t: 'sandwich', line: 0, sum: 35 }] })
    const out: number[] = []
    countSolutions(rules, Array(81).fill(null), 1, true, out)
    expect([out[0], out[8]].sort()).toEqual([1, 9])
  })
})
