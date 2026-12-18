<script setup lang="ts">
import { computed } from 'vue'
import { symbol } from '../engine/format'
import { digitCounts, digitTotal, erase, input, rules, state, undo, undoCount } from '../store'

const selectedEditable = computed(() => state.selected !== null && state.editable[state.selected])
</script>

<template>
  <div class="pad">
    <div class="digits">
      <button
        v-for="d in rules.size"
        :key="d"
        type="button"
        class="digit"
        :data-digit="d"
        :class="{ done: digitCounts[d] >= digitTotal, notes: state.noteMode }"
        :disabled="!selectedEditable"
        @click="input(d)"
      >
        <span class="value">{{ symbol(d) }}</span>
        <span class="left">{{ Math.max(0, digitTotal - digitCounts[d]) || '✓' }}</span>
      </button>
    </div>
    <div class="tools">
      <button type="button" :disabled="!undoCount" @click="undo">
        <span class="icon" aria-hidden="true">↶</span> Undo
      </button>
      <button type="button" :disabled="!selectedEditable" @click="erase">
        <span class="icon" aria-hidden="true">⌫</span> Erase
      </button>
      <button
        type="button"
        class="toggle"
        :class="{ on: state.noteMode }"
        :aria-pressed="state.noteMode"
        @click="state.noteMode = !state.noteMode"
      >
        <span class="icon" aria-hidden="true">✎</span> Notes
        <span class="badge">{{ state.noteMode ? 'ON' : 'OFF' }}</span>
      </button>
    </div>
  </div>
</template>
