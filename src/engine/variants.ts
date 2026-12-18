// The catalog of variants: their rules in one line, their shape, the extra
// constraints that apply to every puzzle, and the kind of clue drawn on the grid.

export type ClueKind = 'killer' | 'thermo' | 'arrow' | 'sandwich' | 'kropki' | 'xv' | 'greater' | 'little' | 'parity'

export interface Variant {
  id: VariantId
  name: string
  group: string
  rules: string
  /** Digits 1 to size; a Samurai is five 9×9 grids. */
  size: 4 | 6 | 9 | 16
  shape: 'square' | 'jigsaw' | 'samurai'
  diagonal?: boolean
  windoku?: boolean
  antiKnight?: boolean
  antiKing?: boolean
  nonConsecutive?: boolean
  clues?: ClueKind
  /** The hardest level its generator can usually reach (small grids stay simple). */
  maxLevel: 1 | 2 | 3
  /** Milliseconds the generator may spend looking for the target level. */
  budget: number
}

const list = [
  { id: 'classic', name: 'Classic', group: 'Classic', rules: 'Fill every row, column and 3×3 box with 1–9.', size: 9, shape: 'square', maxLevel: 3, budget: 3000 },
  { id: 'mini4', name: 'Mini 4×4', group: 'Sizes', rules: 'Fill every row, column and 2×2 box with 1–4.', size: 4, shape: 'square', maxLevel: 1, budget: 300 },
  { id: 'mini6', name: 'Mini 6×6', group: 'Sizes', rules: 'Fill every row, column and 2×3 box with 1–6.', size: 6, shape: 'square', maxLevel: 2, budget: 1200 },
  { id: 'giant', name: 'Giant 16×16', group: 'Sizes', rules: 'Fill every row, column and 4×4 box with 1–9 and A–G.', size: 16, shape: 'square', maxLevel: 2, budget: 6000 },
  { id: 'samurai', name: 'Samurai', group: 'Sizes', rules: 'Five overlapping sudokus: every row, column and box of each 9×9 grid holds 1–9.', size: 9, shape: 'samurai', maxLevel: 2, budget: 6000 },
  { id: 'diagonal', name: 'Diagonal (X)', group: 'Extra regions', rules: 'Classic rules, and both long diagonals also hold 1–9.', size: 9, shape: 'square', diagonal: true, maxLevel: 3, budget: 3000 },
  { id: 'windoku', name: 'Windoku', group: 'Extra regions', rules: 'Classic rules, and the four shaded boxes also hold 1–9.', size: 9, shape: 'square', windoku: true, maxLevel: 3, budget: 3000 },
  { id: 'jigsaw', name: 'Jigsaw', group: 'Extra regions', rules: 'Every row, column and outlined shape holds 1–9.', size: 9, shape: 'jigsaw', maxLevel: 3, budget: 4000 },
  { id: 'antiknight', name: 'Anti-Knight', group: 'Chess', rules: 'Classic rules, and cells a chess knight’s move apart never hold the same digit.', size: 9, shape: 'square', antiKnight: true, maxLevel: 3, budget: 3000 },
  { id: 'antiking', name: 'Anti-King', group: 'Chess', rules: 'Classic rules, and diagonally touching cells never hold the same digit.', size: 9, shape: 'square', antiKing: true, maxLevel: 3, budget: 3000 },
  { id: 'nonconsecutive', name: 'Non-consecutive', group: 'Neighbours', rules: 'Classic rules, and side-by-side cells never hold consecutive digits.', size: 9, shape: 'square', nonConsecutive: true, maxLevel: 3, budget: 3500 },
  { id: 'evenodd', name: 'Even–Odd', group: 'Neighbours', rules: 'Classic rules; a square holds an even digit and a circle an odd one.', size: 9, shape: 'square', clues: 'parity', maxLevel: 3, budget: 3000 },
  { id: 'killer', name: 'Killer', group: 'Clues', rules: 'Classic rules; the digits in each dashed cage add up to its total and never repeat.', size: 9, shape: 'square', clues: 'killer', maxLevel: 3, budget: 4000 },
  { id: 'thermo', name: 'Thermo', group: 'Clues', rules: 'Classic rules; digits rise along each thermometer from its bulb.', size: 9, shape: 'square', clues: 'thermo', maxLevel: 3, budget: 3500 },
  { id: 'arrow', name: 'Arrow', group: 'Clues', rules: 'Classic rules; the digits along an arrow add up to the digit in its circle.', size: 9, shape: 'square', clues: 'arrow', maxLevel: 3, budget: 3500 },
  { id: 'sandwich', name: 'Sandwich', group: 'Clues', rules: 'Classic rules; a number outside the grid is the sum of the digits between the 1 and the 9 of that row or column.', size: 9, shape: 'square', clues: 'sandwich', maxLevel: 3, budget: 4000 },
  { id: 'kropki', name: 'Kropki', group: 'Clues', rules: 'Classic rules; a white dot joins consecutive digits, a black dot joins a digit and its double.', size: 9, shape: 'square', clues: 'kropki', maxLevel: 3, budget: 3500 },
  { id: 'xv', name: 'XV', group: 'Clues', rules: 'Classic rules; digits joined by an X add up to 10, by a V to 5.', size: 9, shape: 'square', clues: 'xv', maxLevel: 3, budget: 3500 },
  { id: 'greater', name: 'Greater-than', group: 'Clues', rules: 'Classic rules; each sign between two cells points to the smaller digit.', size: 9, shape: 'square', clues: 'greater', maxLevel: 3, budget: 3500 },
  { id: 'littlekiller', name: 'Little Killer', group: 'Clues', rules: 'Classic rules; a number outside the grid is the sum of the diagonal its arrow points along (digits may repeat).', size: 9, shape: 'square', clues: 'little', maxLevel: 3, budget: 4000 }
] as const satisfies (Omit<Variant, 'id'> & { id: string })[]

export type VariantId = typeof list[number]['id']

export const VARIANTS = Object.fromEntries(list.map(v => [v.id, v as Variant])) as Record<VariantId, Variant>
export const VARIANT_IDS = list.map(v => v.id) as VariantId[]

/** Variants grouped for the picker, in catalog order. */
export const VARIANT_GROUPS = [...new Set(list.map(v => v.group))].map(group => ({
  group,
  variants: list.filter(v => v.group === group).map(v => VARIANTS[v.id])
}))

export const isVariant = (id: unknown): id is VariantId => typeof id === 'string' && id in VARIANTS

/** Cells of the four extra Windoku boxes (row-major 9×9). */
export const WINDOKU_BOXES = [[1, 1], [1, 5], [5, 1], [5, 5]].map(([r0, c0]) =>
  [0, 1, 2].flatMap(r => [0, 1, 2].map(c => (r0 + r) * 9 + c0 + c))
)

/** The two long diagonals of a square grid. */
export const diagonals = (size: number) => [
  Array.from({ length: size }, (_, k) => k * size + k),
  Array.from({ length: size }, (_, k) => k * size + size - 1 - k)
]

/** Room around the grid, in cells, for clues written outside it: top, right, bottom, left. */
export function marginOf (v: Variant): [number, number, number, number] {
  if (v.clues === 'sandwich') return [0.8, 0.1, 0.1, 0.8]
  if (v.clues === 'little') return [0.8, 0.8, 0.8, 0.8]
  return [0, 0, 0, 0]
}
