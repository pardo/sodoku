import { describe, expect, test } from 'vitest'
import { decodeGame, encodeGame } from '../format'
import { generate } from '../generate'
import { compile, isSolution } from '../rules'
import { solveLogically } from '../solver'
import { VARIANT_IDS } from '../variants'

describe('share links', () => {
  test.each(VARIANT_IDS)('%s survives a round trip', id => {
    const p = generate(id, 'medium', { budget: 200 })
    const notes = p.puzzle.map((v, i) => (v === null && i % 7 === 0 ? 0b101 : 0))
    const board = p.puzzle.map((v, i) => (v === null && i % 5 === 0 ? p.solution[i] : v))
    const game = { def: p.def, grade: p.grade, board, editable: p.puzzle.map(v => v === null), notes }
    const text = encodeGame(game)
    // Only characters that vue-router keeps as they are in a path.
    expect(text).toMatch(/^[\w~;:!().-]+$/)
    expect(decodeGame(text)).toEqual(game)
  })

  test('giant boards write 10–16 as A–G, notes included', () => {
    const p = generate('giant', 'easy', { budget: 200 })
    const notes = p.puzzle.map(() => 1 << 15)
    const text = encodeGame({ def: p.def, grade: p.grade, board: p.puzzle, editable: p.puzzle.map(v => v === null), notes })
    expect(text).toContain('(G)')
    expect(decodeGame(text).notes[0]).toBe(1 << 15)
  })

  test('an old link (cells numbered column by column) loads turned to row order', () => {
    const old = '!816!79534!27423!869!153!5!9!2148!7629!85!71!46!35634.9187!17!48!63!5294!8563!2!7!916!319!47258!92715!863!4'
    const game = decodeGame(old)
    expect(game.def.variant).toBe('classic')
    // Old cell 1 was row 2, column 1; old cell 2 was row 3, column 1.
    expect(game.board[0]).toBe(8)
    expect(game.board[9]).toBe(1)
    expect(game.board[18]).toBe(6)
    expect(game.editable[0]).toBe(false)
    expect(game.board[40]).toBeNull()
    const rules = compile(game.def)
    const solved = solveLogically(rules, game.board, 1)!
    expect(solved.solution[40]).toBe(2)
    expect(isSolution(rules, solved.solution)).toBe(true)
  })

  test('rejects malformed links', () => {
    expect(() => decodeGame('nope~~~')).toThrow()
    expect(() => decodeGame('classic~~~123')).toThrow()
    expect(() => decodeGame('jigsaw~medium~~' + '.'.repeat(81))).toThrow()
    expect(() => decodeGame('killer~medium~c10:zz~' + '.'.repeat(81))).toThrow()
  })
})
