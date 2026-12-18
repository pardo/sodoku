<script setup lang="ts">
import { computed } from 'vue'
import { PEERS, hasError, hasNote, state } from '../store'

const props = defineProps<{ index: number }>()

const number = computed(() => state.board[props.index])
const selected = computed(() => state.selected === props.index)
const selectedNumber = computed(() => (state.selected === null ? null : state.board[state.selected]))

const classes = computed(() => ({
  given: !state.editable[props.index],
  selected: selected.value,
  // Same row, column or box as the selected cell.
  related: state.selected !== null && PEERS[state.selected].has(props.index),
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
    :data-index="index"
    :aria-label="`Row ${(index % 9) + 1}, column ${Math.floor(index / 9) + 1}: ${number ?? 'empty'}`"
    :aria-pressed="selected"
    @click="state.selected = index"
  >
    <span v-if="number !== null" class="number">{{ number }}</span>
    <!-- Always there when the cell is empty, so notes can pop in and puff away. -->
    <span v-else class="notes">
      <span
        v-for="d in 9"
        :key="d"
        :class="{ match: d === selectedNumber && hasNote(index, d) }"
      >
        <Transition name="note"><span v-if="hasNote(index, d)">{{ d }}</span></Transition>
      </span>
    </span>
  </button>
</template>
