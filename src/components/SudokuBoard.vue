<script setup lang="ts">
import { computed } from 'vue'
import { rules } from '../store'
import SudokuCell from './SudokuCell.vue'
import ClueLayer from './ClueLayer.vue'

const cells = computed(() => [...Array(rules.value.shape.count).keys()])
</script>

<template>
  <!-- A Samurai is wider than a phone: it scrolls sideways inside this frame. -->
  <div class="board-frame">
    <div class="board" :class="`variant-${rules.variant.id}`">
      <SudokuCell v-for="index in cells" :key="index" :index="index" />
      <ClueLayer />
    </div>
  </div>
</template>
