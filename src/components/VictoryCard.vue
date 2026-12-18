<script setup lang="ts">
import { DIFFICULTIES, GRADES, type Difficulty } from '../engine/generate'
import { difficultiesFor, newGame, rules, state } from '../store'
import { celebrating } from '../victory'

function changeDifficulty (event: Event) {
  state.difficulty = (event.target as HTMLSelectElement).value as Difficulty
}
</script>

<template>
  <Transition name="victory" appear>
    <div v-if="celebrating" class="victory-card" role="status" aria-labelledby="victory-title">
      <h2 id="victory-title">Solved!</h2>
      <p>{{ state.grade ? `${GRADES[state.grade]} ` : '' }}{{ rules.variant.name }} puzzle complete</p>
      <select :value="state.difficulty" aria-label="Difficulty" :disabled="state.generating" @change="changeDifficulty">
        <option v-for="d in difficultiesFor(state.variant)" :key="d" :value="d">{{ DIFFICULTIES[d].label }}</option>
      </select>
      <button type="button" :disabled="state.generating" @click="newGame()">
        {{ state.generating ? 'Generating…' : 'New Game' }}
      </button>
    </div>
  </Transition>
</template>
