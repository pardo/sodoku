import { describe, expect, test } from 'vitest'
import { boxRegions, randomRegions, regionsValid, samuraiShape, shapeUnits, squareShape } from '../shape'

describe('square grids', () => {
  test.each([4, 6, 9, 16])('%i×%i has rows, columns and boxes holding every digit', size => {
    const shape = squareShape(size)
    const units = shapeUnits(shape)
    expect(shape.count).toBe(size * size)
    expect(units).toHaveLength(3 * size)
    for (const unit of units) expect(new Set(unit).size).toBe(size)
    // Every cell is in exactly one row, one column and one box.
    const seen = Array(shape.count).fill(0)
    units.flat().forEach(c => seen[c]++)
    expect(seen.every(n => n === 3)).toBe(true)
  })

  test('6×6 boxes are two rows by three columns', () => {
    expect(boxRegions(6).slice(0, 6)).toEqual([0, 0, 0, 1, 1, 1])
    expect(boxRegions(6).slice(6, 12)).toEqual([0, 0, 0, 1, 1, 1])
    expect(boxRegions(6).slice(12, 18)).toEqual([2, 2, 2, 3, 3, 3])
  })
})

describe('samurai', () => {
  const shape = samuraiShape()

  test('has 369 cells over five grids that share their corner boxes', () => {
    expect(shape.count).toBe(369)
    expect(shape.grids).toHaveLength(5)
    // 5 grids × 27 units, less the 4 boxes the centre grid shares.
    expect(shapeUnits(shape)).toHaveLength(131)
  })

  test('leaves holes between the outer grids', () => {
    expect(shape.grid[10]).toBe(-1)
    expect(shape.grid[10 * 21 + 0]).toBe(-1)
    expect(shape.grid[10 * 21 + 10]).toBeGreaterThanOrEqual(0)
  })
})

describe('jigsaw regions', () => {
  test('random regions are nine connected pieces of nine cells', () => {
    for (let k = 0; k < 20; k++) {
      const regions = randomRegions()
      expect(regionsValid(9, regions)).toBe(true)
      expect(regions).not.toEqual(boxRegions(9))
    }
  })

  test('rejects broken layouts', () => {
    const regions = boxRegions(9)
    ;[regions[0], regions[80]] = [regions[80], regions[0]]
    expect(regionsValid(9, regions)).toBe(false)
    expect(regionsValid(9, regions.slice(1))).toBe(false)
  })
})
