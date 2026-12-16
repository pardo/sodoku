<script setup lang="ts">
import SudokuCell from './SudokuCell.vue'

// Cell indexes are column-major (index = col * 9 + row); render blocks and cells row by row.
const blocks = [0, 1, 2].flatMap(br => [0, 1, 2].map(bc =>
  [0, 1, 2].flatMap(r => [0, 1, 2].map(c => (bc * 3 + c) * 9 + br * 3 + r))
))
</script>

<template>
  <div class="board">
    <div v-for="(block, b) in blocks" :key="b" class="block">
      <SudokuCell v-for="index in block" :key="index" :index="index" />
    </div>
  </div>
</template>
