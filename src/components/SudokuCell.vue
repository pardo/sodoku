<script setup lang="ts">
import { computed } from 'vue'
import { symbol } from '../engine/format'
import { at } from '../engine/shape'
import { WINDOKU_BOXES } from '../engine/variants'
import { hasError, hasNote, rules, state } from '../store'

const props = defineProps<{ index: number }>()

const number = computed(() => state.board[props.index])
const selected = computed(() => state.selected === props.index)
const selectedNumber = computed(() => (state.selected === null ? null : state.board[state.selected]))
const row = computed(() => rules.value.shape.row[props.index])
const col = computed(() => rules.value.shape.col[props.index])

/** What never changes during a game: borders, shading and marks. */
const layout = computed(() => {
  const { shape, variant, def } = rules.value
  const i = props.index
  const r = shape.row[i]
  const c = shape.col[i]
  const region = shape.region[i]
  const right = at(shape, r, c + 1)
  const down = at(shape, r + 1, c)
  const parity = def.clues.find(clue => clue.t === 'parity' && clue.cell === i)
  const firstOfCage = def.clues.some(clue => clue.t === 'cage' && Math.min(...clue.cells) === i)
  return {
    // Thick lines where regions meet; the outer edge on every open side.
    'edge-top': at(shape, r - 1, c) < 0,
    'edge-left': at(shape, r, c - 1) < 0,
    'edge-right': right < 0 || shape.region[right] !== region,
    'edge-bottom': down < 0 || shape.region[down] !== region,
    shaded: variant.windoku && WINDOKU_BOXES.some(box => box.includes(i)),
    even: parity?.t === 'parity' && parity.even,
    odd: parity?.t === 'parity' && !parity.even,
    labelled: firstOfCage
  }
})

const classes = computed(() => ({
  ...layout.value,
  given: !state.editable[props.index],
  selected: selected.value,
  // Same row, column or region as the selected cell.
  related: state.selected !== null && rules.value.related[state.selected].has(props.index),
  // Same digit as the selected cell.
  same: selectedNumber.value !== null && number.value === selectedNumber.value,
  error: hasError(props.index),
  remote: Object.values(state.remoteSelected).includes(props.index)
}))
</script>

<template>
  <button
    type="button"
    class="cell"
    :class="classes"
    :style="{ gridRow: row + 1, gridColumn: col + 1 }"
    :data-index="index"
    :data-row="row"
    :data-col="col"
    :aria-label="`Row ${row + 1}, column ${col + 1}: ${number ? symbol(number) : 'empty'}`"
    :aria-pressed="selected"
    @click="state.selected = index"
  >
    <span v-if="number !== null" class="number">{{ symbol(number) }}</span>
    <!-- Always there when the cell is empty, so notes can pop in and puff away. -->
    <span v-else class="notes">
      <span
        v-for="d in rules.size"
        :key="d"
        :class="{ match: d === selectedNumber && hasNote(index, d) }"
      >
        <Transition name="note"><span v-if="hasNote(index, d)">{{ symbol(d) }}</span></Transition>
      </span>
    </span>
  </button>
</template>
