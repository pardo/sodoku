import { describe, expect, test } from 'vitest'
import { compile, violations, type Cell, type Clue, type Def } from '../rules'
import type { VariantId } from '../variants'

const empty = (n = 81): Cell[] => Array(n).fill(null)
const board = (entries: Record<number, number>, n = 81) => {
  const b = empty(n)
  for (const [i, v] of Object.entries(entries)) b[Number(i)] = v
  return b
}
const bad = (variant: VariantId, clues: Clue[], entries: Record<number, number>) =>
  [...violations(compile({ variant, clues } as Def), board(entries))].sort((a, b) => a - b)

describe('violations', () => {
  test('a repeat in a row, column or box', () => {
    expect(bad('classic', [], { 0: 5, 8: 5 })).toEqual([0, 8])
    expect(bad('classic', [], { 0: 5, 72: 5 })).toEqual([0, 72])
    expect(bad('classic', [], { 0: 5, 20: 5 })).toEqual([0, 20])
    expect(bad('classic', [], { 0: 5, 31: 5 })).toEqual([])
  })

  test('extra regions and chess moves', () => {
    expect(bad('diagonal', [], { 0: 3, 80: 3 })).toEqual([0, 80])
    expect(bad('windoku', [], { 10: 4, 30: 4 })).toEqual([10, 30])
    expect(bad('antiknight', [], { 0: 7, 11: 7 })).toEqual([0, 11])
    expect(bad('antiking', [], { 0: 7, 10: 7 })).toEqual([0, 10])
    expect(bad('nonconsecutive', [], { 0: 4, 1: 5 })).toEqual([0, 1])
    expect(bad('nonconsecutive', [], { 0: 4, 1: 6 })).toEqual([])
  })

  test('killer cages: too big a total, or a repeat', () => {
    const cage: Clue = { t: 'cage', cells: [0, 1, 2], sum: 10 }
    expect(bad('killer', [cage], { 0: 9, 1: 2 })).toEqual([0, 1])
    expect(bad('killer', [cage], { 0: 5, 1: 3, 2: 2 })).toEqual([])
    expect(bad('killer', [{ t: 'cage', cells: [0, 9], sum: 8 }], { 0: 4, 9: 4 })).toEqual([0, 9])
  })

  test('thermometers rise from the bulb', () => {
    const thermo: Clue = { t: 'thermo', cells: [0, 1, 2] }
    expect(bad('thermo', [thermo], { 0: 5, 2: 6 })).toEqual([0, 2])
    expect(bad('thermo', [thermo], { 0: 5, 2: 7 })).toEqual([])
    // The bulb of a three-cell thermometer can't hold 8 or 9.
    expect(bad('thermo', [thermo], { 0: 8 })).toEqual([0])
  })

  test('arrows add up to their circle', () => {
    const arrow: Clue = { t: 'arrow', cells: [0, 1, 2] }
    expect(bad('arrow', [arrow], { 0: 5, 1: 3, 2: 3 })).toEqual([0, 1, 2])
    expect(bad('arrow', [arrow], { 0: 5, 1: 2, 2: 3 })).toEqual([])
    expect(bad('arrow', [arrow], { 0: 2, 1: 2 })).toEqual([0, 1])
  })

  test('dots, X and V, and greater-than signs', () => {
    expect(bad('kropki', [{ t: 'kropki', a: 0, b: 1, black: false }], { 0: 3, 1: 5 })).toEqual([0, 1])
    expect(bad('kropki', [{ t: 'kropki', a: 0, b: 1, black: true }], { 0: 3, 1: 6 })).toEqual([])
    expect(bad('xv', [{ t: 'xv', a: 0, b: 1, x: true }], { 0: 3, 1: 6 })).toEqual([0, 1])
    expect(bad('xv', [{ t: 'xv', a: 0, b: 1, x: false }], { 0: 3, 1: 2 })).toEqual([])
    expect(bad('greater', [{ t: 'gt', a: 0, b: 1 }], { 0: 3, 1: 6 })).toEqual([0, 1])
  })

  test('sandwiches, little killers and parity', () => {
    const row = [1, 2, 3, 9, 4, 5, 6, 7, 8]
    const entries = Object.fromEntries(row.map((v, c) => [c, v]))
    expect(bad('sandwich', [{ t: 'sandwich', line: 0, sum: 5 }], entries)).toEqual([])
    expect(bad('sandwich', [{ t: 'sandwich', line: 0, sum: 6 }], entries)).toHaveLength(9)
    expect(bad('littlekiller', [{ t: 'little', cells: [0, 10], sum: 4 }], { 0: 2, 10: 3 })).toEqual([0, 10])
    expect(bad('evenodd', [{ t: 'parity', cell: 0, even: true }], { 0: 3 })).toEqual([0])
  })
})

describe('killer innies and outies', () => {
  test('a cage poking out of a row leaves a known total outside it', () => {
    // Row 0: two cages inside it, and a third that pokes down from cell 8 into cell 17.
    const clues: Clue[] = [
      { t: 'cage', cells: [0, 1, 2, 3], sum: 10 },
      { t: 'cage', cells: [4, 5, 6, 7], sum: 26 },
      { t: 'cage', cells: [8, 17], sum: 12 }
    ]
    // Fill the rest of the grid with single-cell cages so every cell is caged.
    for (let i = 9; i < 81; i++) if (i !== 17) clues.push({ t: 'cage', cells: [i], sum: 1 })
    const rules = compile({ variant: 'killer', clues })
    // Row 0 adds up to 45, so cell 8 is 45 - 36 = 9, and cell 17 is 3.
    expect(rules.sums.some(s => s.derived && s.cells.length === 1 && s.cells[0] === 8 && s.target === 9)).toBe(true)
    expect(rules.sums.some(s => s.derived && s.cells.length === 1 && s.cells[0] === 17 && s.target === 3)).toBe(true)
  })
})
