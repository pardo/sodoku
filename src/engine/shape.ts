// The geometry of a puzzle: where its cells sit and which groups of cells must
// hold every digit once.
//
// Cells are numbered row by row over a canvas of `rows` × `cols` positions. A
// square grid fills its canvas; a Samurai leaves holes between its five grids.

export interface SubGrid {
  rows: number[][]
  cols: number[][]
  regions: number[][]
}

export interface Shape {
  /** Digits run from 1 to `size`. */
  size: number
  rows: number
  cols: number
  count: number
  row: number[]
  col: number[]
  /** The cell at each canvas position (row * cols + col), or -1 for a hole. */
  grid: Int16Array
  /** Region (box or jigsaw piece) of each cell, for drawing thick borders. */
  region: number[]
  /** Each sub-grid's rows, columns and regions; a square grid has one. */
  grids: SubGrid[]
}

export const at = (shape: Shape, r: number, c: number) =>
  r < 0 || c < 0 || r >= shape.rows || c >= shape.cols ? -1 : shape.grid[r * shape.cols + c]

/** Box sizes for each square grid size: [box rows, box columns]. */
export const BOXES: Record<number, [number, number]> = { 4: [2, 2], 6: [2, 3], 9: [3, 3], 16: [4, 4] }

/** Standard box of every cell of a `size` × `size` grid, row-major. */
export function boxRegions (size: number): number[] {
  const [br, bc] = BOXES[size]
  return Array.from({ length: size * size }, (_, i) => {
    const r = Math.floor(i / size)
    const c = i % size
    return Math.floor(r / br) * (size / bc) + Math.floor(c / bc)
  })
}

/** A square grid, with standard boxes or the given jigsaw regions (region id per cell). */
export function squareShape (size: number, regions = boxRegions(size)): Shape {
  const count = size * size
  const row = Array.from({ length: count }, (_, i) => Math.floor(i / size))
  const col = Array.from({ length: count }, (_, i) => i % size)
  const grid = Int16Array.from({ length: count }, (_, i) => i)
  const lines = (pick: (k: number, j: number) => number) =>
    Array.from({ length: size }, (_, k) => Array.from({ length: size }, (_, j) => pick(k, j)))
  const groups = Array.from({ length: size }, () => [] as number[])
  regions.forEach((g, i) => groups[g].push(i))
  return {
    size,
    rows: size,
    cols: size,
    count,
    row,
    col,
    grid,
    region: regions.slice(),
    grids: [{ rows: lines((k, j) => k * size + j), cols: lines((k, j) => j * size + k), regions: groups }]
  }
}

/** Where the five 9×9 grids of a Samurai sit on its 21×21 canvas. */
export const SAMURAI_ORIGINS: [number, number][] = [[0, 0], [0, 12], [6, 6], [12, 0], [12, 12]]

export function samuraiShape (): Shape {
  const rows = 21
  const cols = 21
  const grid = new Int16Array(rows * cols).fill(-1)
  const row: number[] = []
  const col: number[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (SAMURAI_ORIGINS.some(([r0, c0]) => r >= r0 && r < r0 + 9 && c >= c0 && c < c0 + 9)) {
        grid[r * cols + c] = row.length
        row.push(r)
        col.push(c)
      }
    }
  }
  const cell = (r: number, c: number) => grid[r * cols + c]
  // Boxes line up with the canvas every three cells, so a box is its canvas block.
  const region = row.map((r, i) => Math.floor(r / 3) * 7 + Math.floor(col[i] / 3))
  const grids = SAMURAI_ORIGINS.map(([r0, c0]) => {
    const nine = [...Array(9).keys()]
    return {
      rows: nine.map(k => nine.map(j => cell(r0 + k, c0 + j))),
      cols: nine.map(k => nine.map(j => cell(r0 + j, c0 + k))),
      regions: nine.map(b => nine.map(j => cell(r0 + Math.floor(b / 3) * 3 + Math.floor(j / 3), c0 + (b % 3) * 3 + (j % 3))))
    }
  })
  return { size: 9, rows, cols, count: row.length, row, col, grid, region, grids }
}

/** Every group of cells that must hold each digit once, without duplicates. */
export function shapeUnits (shape: Shape): number[][] {
  const seen = new Set<string>()
  const units: number[][] = []
  for (const g of shape.grids) {
    for (const unit of [...g.rows, ...g.cols, ...g.regions]) {
      const key = [...unit].sort((a, b) => a - b).join(',')
      if (seen.has(key)) continue
      seen.add(key)
      units.push(unit)
    }
  }
  return units
}

/** The orthogonal neighbours of every cell. */
export function neighbours (shape: Shape, diagonal = false): number[][] {
  const steps = diagonal
    ? [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
    : [[-1, 0], [0, -1], [0, 1], [1, 0]]
  return shape.row.map((r, i) => steps.map(([dr, dc]) => at(shape, r + dr, shape.col[i] + dc)).filter(n => n >= 0))
}

/** Whether every region is one connected piece of `size` cells. */
export function regionsValid (size: number, regions: number[]): boolean {
  if (regions.length !== size * size) return false
  const counts = Array(size).fill(0)
  for (const g of regions) {
    if (!(g >= 0 && g < size)) return false
    counts[g]++
  }
  if (counts.some(n => n !== size)) return false
  const shape = squareShape(size, regions)
  const near = neighbours(shape)
  return shape.grids[0].regions.every(cells => {
    const seen = new Set([cells[0]])
    const stack = [cells[0]]
    while (stack.length) {
      for (const n of near[stack.pop()!]) {
        if (regions[n] === regions[cells[0]] && !seen.has(n)) {
          seen.add(n)
          stack.push(n)
        }
      }
    }
    return seen.size === size
  })
}

/**
 * Random jigsaw regions: starts from the standard boxes and swaps cells across
 * region borders, keeping every region in one piece.
 */
export function randomRegions (size = 9, swaps = 300, random = Math.random): number[] {
  const regions = boxRegions(size)
  const shape = squareShape(size)
  const near = neighbours(shape)
  const connected = (g: number) => {
    const cells = regions.flatMap((r, i) => (r === g ? [i] : []))
    const seen = new Set([cells[0]])
    const stack = [cells[0]]
    while (stack.length) {
      for (const n of near[stack.pop()!]) {
        if (regions[n] === g && !seen.has(n)) {
          seen.add(n)
          stack.push(n)
        }
      }
    }
    return seen.size === cells.length
  }
  let done = 0
  for (let tries = 0; done < swaps && tries < swaps * 40; tries++) {
    // A cell of region B next to region A joins A, and a cell of A next to B joins B,
    // so both keep their size.
    const b = Math.floor(random() * regions.length)
    const nearA = near[b].filter(n => regions[n] !== regions[b])
    if (!nearA.length) continue
    const ra = regions[nearA[Math.floor(random() * nearA.length)]]
    const rb = regions[b]
    const fromA = regions.flatMap((r, i) => (r === ra && near[i].some(n => n !== b && regions[n] === rb) ? [i] : []))
    if (!fromA.length) continue
    const d = fromA[Math.floor(random() * fromA.length)]
    regions[b] = ra
    regions[d] = rb
    if (connected(ra) && connected(rb)) {
      done++
    } else {
      regions[b] = rb
      regions[d] = ra
    }
  }
  return regions
}
