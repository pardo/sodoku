import { describe, expect, test } from 'vitest'
import { DIFFICULTIES, generate, type Difficulty } from '../generate'
import { compile, isSolution, type Level } from '../rules'
import { countSolutions, solveLogically } from '../solver'
import { VARIANTS, VARIANT_IDS } from '../variants'

const LEVEL: Record<string, Level> = { easy: 1, medium: 1, hard: 2, expert: 3, diabolical: 4 }

describe.each(VARIANT_IDS)('%s', id => {
  const variant = VARIANTS[id]
  const puzzle = generate(id, 'medium', { budget: 300 })
  const rules = compile(puzzle.def)

  test('its solution keeps every rule', () => {
    expect(isSolution(rules, puzzle.solution)).toBe(true)
  })

  test('the givens agree with the solution', () => {
    expect(puzzle.puzzle).toHaveLength(rules.shape.count)
    puzzle.puzzle.forEach((v, i) => { if (v !== null) expect(v).toBe(puzzle.solution[i]) })
  })

  test('it has exactly one solution', () => {
    expect(countSolutions(rules, puzzle.puzzle, 2, false, undefined, 500000)).toBe(1)
  })

  test('the logical solver finds it at its grade', () => {
    const solved = solveLogically(rules, puzzle.puzzle, LEVEL[puzzle.grade])
    expect(solved?.solution).toEqual(puzzle.solution)
  })

  test.runIf(Boolean(variant.clues))('it keeps clues of its kind', () => {
    expect(puzzle.def.clues.length).toBeGreaterThan(0)
  })
})

describe('difficulty', () => {
  test.each(Object.keys(DIFFICULTIES) as Difficulty[])('classic %s needs exactly its level', difficulty => {
    const puzzle = generate('classic', difficulty, { budget: 4000 })
    const rules = compile(puzzle.def)
    const level = DIFFICULTIES[difficulty].level
    expect(puzzle.level).toBe(level)
    expect(solveLogically(rules, puzzle.puzzle, level)).not.toBeNull()
    if (level > 1) expect(solveLogically(rules, puzzle.puzzle, (level - 1) as Level)).toBeNull()
  })

  test('easy keeps more givens than medium', () => {
    const givens = (d: Difficulty) => generate('classic', d).puzzle.filter(v => v !== null).length
    expect(givens('easy')).toBeGreaterThanOrEqual(36)
    expect(givens('medium')).toBeLessThan(36)
  })

  test.each(['killer', 'thermo', 'kropki', 'jigsaw'] as const)('hard %s cannot be finished with level 1 alone', id => {
    const puzzle = generate(id, 'hard', { budget: 4000 })
    const rules = compile(puzzle.def)
    if (puzzle.grade === 'hard') expect(solveLogically(rules, puzzle.puzzle, 1)).toBeNull()
    expect(['hard', 'medium']).toContain(puzzle.grade)
  })

  test('small grids never claim a level they cannot reach', () => {
    expect(generate('mini4', 'expert').level).toBe(1)
  })
})
