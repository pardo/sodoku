<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../engine/shape'
import { marginOf } from '../engine/variants'
import { rules } from '../store'

// Drawn over the cells in grid units: cell (r, c) spans x c…c+1, y r…r+1.

const INSET = 0.09

const shape = computed(() => rules.value.shape)
const margin = computed(() => marginOf(rules.value.variant))
const viewBox = computed(() => {
  const [top, right, bottom, left] = margin.value
  return `${-left} ${-top} ${shape.value.cols + left + right} ${shape.value.rows + top + bottom}`
})

const centre = (i: number): [number, number] => [shape.value.col[i] + 0.5, shape.value.row[i] + 0.5]
const pts = (points: [number, number][]) => points.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ')

/** Dashed outlines, inset from the cell edges, with the total in the top-left corner. */
const cages = computed(() => rules.value.def.clues.flatMap(clue => {
  if (clue.t !== 'cage') return []
  const s = shape.value
  const inside = new Set(clue.cells)
  const has = (r: number, c: number) => inside.has(at(s, r, c))
  const first = Math.min(...clue.cells)
  const label = String(clue.sum)
  const d = INSET
  const segments: string[] = []
  for (const i of clue.cells) {
    const r = s.row[i]
    const c = s.col[i]
    const [U, D, L, R] = [has(r - 1, c), has(r + 1, c), has(r, c - 1), has(r, c + 1)]
    const [UL, UR, DL, DR] = [has(r - 1, c - 1), has(r - 1, c + 1), has(r + 1, c - 1), has(r + 1, c + 1)]
    // Each open side runs to where it meets the next one, round the corners inside or out.
    const from = (near: boolean, diag: boolean) => (near ? (diag ? -d : 0) : d)
    const to = (near: boolean, diag: boolean) => (near ? (diag ? d : 0) : -d)
    if (!U) {
      const x1 = i === first ? c + d + 0.15 * label.length + 0.05 : c + from(L, UL)
      segments.push(`M${x1} ${r + d}H${c + 1 + to(R, UR)}`)
    }
    if (!D) segments.push(`M${c + from(L, DL)} ${r + 1 - d}H${c + 1 + to(R, DR)}`)
    if (!L) {
      const y1 = i === first ? r + 0.36 : r + from(U, UL)
      segments.push(`M${c + d} ${y1}V${r + 1 + to(D, DL)}`)
    }
    if (!R) segments.push(`M${c + 1 - d} ${r + from(U, UR)}V${r + 1 + to(D, DR)}`)
  }
  return [{ path: segments.join(''), x: s.col[first] + 0.06, y: s.row[first] + 0.27, label }]
}))

const thermos = computed(() => rules.value.def.clues.flatMap(clue =>
  clue.t === 'thermo' ? [{ bulb: centre(clue.cells[0]), line: pts(clue.cells.map(centre)) }] : []
))

const arrows = computed(() => rules.value.def.clues.flatMap(clue => {
  if (clue.t !== 'arrow') return []
  const [circle, ...shaft] = clue.cells.map(centre)
  const R = 0.38
  const [nx, ny] = shaft[0]
  const len = Math.hypot(nx - circle[0], ny - circle[1])
  const startPoint: [number, number] = [circle[0] + (nx - circle[0]) / len * R, circle[1] + (ny - circle[1]) / len * R]
  const end = shaft[shaft.length - 1]
  const before = shaft.length > 1 ? shaft[shaft.length - 2] : circle
  const a = Math.atan2(end[1] - before[1], end[0] - before[0])
  const head = [a + 2.6, a - 2.6].map(t => [end[0] + Math.cos(t) * 0.22, end[1] + Math.sin(t) * 0.22] as [number, number])
  return [{ circle, line: pts([startPoint, ...shaft]), head: pts([head[0], end, head[1]]) }]
}))

/** Marks on the edge between two cells. */
const edges = computed(() => rules.value.def.clues.flatMap(clue => {
  if (clue.t !== 'kropki' && clue.t !== 'xv' && clue.t !== 'gt') return []
  const [ax, ay] = centre(clue.a)
  const [bx, by] = centre(clue.b)
  const x = (ax + bx) / 2
  const y = (ay + by) / 2
  if (clue.t === 'kropki') return [{ kind: clue.black ? 'black' : 'white', x, y, text: '', chevron: '' }]
  if (clue.t === 'xv') return [{ kind: 'xv', x, y, text: clue.x ? 'X' : 'V', chevron: '' }]
  // The chevron opens towards the greater digit and points at the smaller one.
  const ux = bx - ax
  const uy = by - ay
  const chevron = pts([
    [x - ux * 0.09 - uy * 0.14, y - uy * 0.09 + ux * 0.14],
    [x + ux * 0.09, y + uy * 0.09],
    [x - ux * 0.09 + uy * 0.14, y - uy * 0.09 - ux * 0.14]
  ])
  return [{ kind: 'gt', x, y, text: '', chevron }]
}))

/** Totals outside the grid: sandwiches beside their row or above their column, little killers on their diagonal. */
const outside = computed(() => {
  const s = shape.value
  const [top, , , left] = margin.value
  return rules.value.def.clues.flatMap(clue => {
    if (clue.t === 'sandwich') {
      const row = clue.line < s.size
      const k = row ? clue.line : clue.line - s.size
      return [{ x: row ? -left / 2 : k + 0.5, y: row ? k + 0.5 : -top / 2, text: String(clue.sum), arrow: '' }]
    }
    if (clue.t === 'little') {
      const [x0, y0] = centre(clue.cells[0])
      const [x1, y1] = centre(clue.cells[1])
      const dx = x1 - x0
      const dy = y1 - y0
      const x = x0 - dx * 0.98
      const y = y0 - dy * 0.98
      const tip: [number, number] = [x + dx * 0.5, y + dy * 0.5]
      const arrow = pts([[tip[0] - dx * 0.16, tip[1]], tip, [tip[0], tip[1] - dy * 0.16]])
      return [{ x: x - dx * 0.06, y: y - dy * 0.06, text: String(clue.sum), arrow: `${pts([[x + dx * 0.22, y + dy * 0.22], tip])}|${arrow}` }]
    }
    return []
  })
})

const diagonals = computed(() => {
  if (!rules.value.variant.diagonal) return []
  const n = shape.value.size
  return [pts([[0, 0], [n, n]]), pts([[n, 0], [0, n]])]
})
</script>

<template>
  <svg class="clues" :viewBox="viewBox" aria-hidden="true">
    <polyline v-for="(line, k) in diagonals" :key="`d${k}`" class="diagonal" :points="line" />
    <g v-for="(t, k) in thermos" :key="`t${k}`" class="thermo">
      <polyline :points="t.line" />
      <circle :cx="t.bulb[0]" :cy="t.bulb[1]" r="0.33" />
    </g>
    <g v-for="(a, k) in arrows" :key="`a${k}`" class="arrow">
      <circle :cx="a.circle[0]" :cy="a.circle[1]" r="0.38" />
      <polyline :points="a.line" />
      <polyline :points="a.head" />
    </g>
    <g v-for="(c, k) in cages" :key="`c${k}`" class="cage">
      <path :d="c.path" />
      <text :x="c.x" :y="c.y">{{ c.label }}</text>
    </g>
    <g v-for="(e, k) in edges" :key="`e${k}`" :class="['edge', e.kind]">
      <circle v-if="e.kind === 'white' || e.kind === 'black'" :cx="e.x" :cy="e.y" r="0.1" />
      <text v-else-if="e.kind === 'xv'" :x="e.x" :y="e.y">{{ e.text }}</text>
      <polyline v-else :points="e.chevron" />
    </g>
    <g v-for="(o, k) in outside" :key="`o${k}`" class="outside">
      <text :x="o.x" :y="o.y">{{ o.text }}</text>
      <template v-if="o.arrow">
        <polyline v-for="(p, j) in o.arrow.split('|')" :key="j" :points="p" />
      </template>
    </g>
  </svg>
</template>
