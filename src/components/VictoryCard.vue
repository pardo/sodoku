<script setup lang="ts">
import { newGame, state } from '../store'
import { DIFFICULTIES, gradeLabel, type Difficulty } from '../sudoku'
import { celebrating } from '../victory'

function changeDifficulty (event: Event) {
  state.difficulty = (event.target as HTMLSelectElement).value as Difficulty
}
</script>

<template>
  <Transition name="victory" appear>
    <div v-if="celebrating" class="victory-card" role="status" aria-labelledby="victory-title">
      <h2 id="victory-title">Solved!</h2>
      <p v-if="state.level">{{ gradeLabel(state.level, state.editable.filter(e => !e).length) }} puzzle complete</p>
      <select :value="state.difficulty" aria-label="Difficulty" :disabled="state.generating" @change="changeDifficulty">
          <option v-for="(d, key) in DIFFICULTIES" :key="key" :value="key">{{ d.label }}</option>
      </select>
      <button type="button" :disabled="state.generating" @click="newGame()">
          {{ state.generating ? 'Generating…' : 'New Game' }}
      </button>
    </div>
  </Transition>
</template>
