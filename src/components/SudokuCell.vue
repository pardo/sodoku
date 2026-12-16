<script setup lang="ts">
import { computed, ref } from 'vue'
import NumberPicker from './NumberPicker.vue'
import { hasError, hoveredIndexes, setMark, setNumber, state } from '../store'

const props = defineProps<{ index: number }>()

/** What the open picker will set: the centre number or one of the 8 pencil-mark slots. */
const target = ref<'center' | number>('center')

const number = computed(() => state.board[props.index])
const marks = computed(() => state.marks[props.index])
const editable = computed(() => state.editable[props.index])
const error = computed(() => hasError(props.index))
const hovered = computed(() => hoveredIndexes.value.includes(props.index))
const pickerOpen = computed(() => state.pickerIndex === props.index)
const disabled = computed(() => (target.value === 'center' ? [] : marks.value))

// Grid positions of the 8 mark slots around the centre (slot 4 of the 3x3 grid is the number).
const SLOTS = [0, 1, 2, 3, null, 4, 5, 6, 7] as const

function clickMark (slot: number) {
  if (!editable.value || number.value !== null) return
  if (marks.value[slot] !== null) {
    setMark(props.index, slot, null)
  } else {
    target.value = slot
    state.pickerIndex = props.index
  }
}

function clickCenter () {
  if (!editable.value) return
  if (number.value !== null) {
    setNumber(props.index, null)
  } else {
    target.value = 'center'
    state.pickerIndex = props.index
  }
}

function selected (n: number) {
  if (target.value === 'center') setNumber(props.index, n)
  else setMark(props.index, target.value, n)
  state.pickerIndex = null
}
</script>

<template>
  <div class="cell-wrap" @pointerenter="state.hoveredIndex = index">
    <NumberPicker v-if="pickerOpen" :disabled="disabled" @selected="selected" />
    <div
      v-else
      class="cell"
      :class="{ active: hovered, editable, filled: number !== null }"
    >
      <template v-for="(slot, i) in SLOTS" :key="i">
        <span v-if="slot === null" class="number" :class="{ error }" @click="clickCenter">{{ number }}</span>
        <span v-else class="mark" @click="clickMark(slot)">{{ marks[slot] }}</span>
      </template>
    </div>
  </div>
</template>
