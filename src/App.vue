<script setup lang="ts">
import { ref } from 'vue'
import SudokuBoard from './components/SudokuBoard.vue'
import { isVictory, newGame, resetBoard, state } from './store'
import { DIFFICULTIES, gradeLabel, type Difficulty } from './sudoku'
import { join, leave, randomRoomCode, room, shareLink } from './multiplayer'

window.addEventListener('keydown', event => {
  if (event.key === 'Escape') state.pickerIndex = null
})

const copied = ref(false)

function startNewGame () {
  if (!state.generating) newGame()
}

function changeDifficulty (event: Event) {
  newGame((event.target as HTMLSelectElement).value as Difficulty)
}

function playTogether () {
  join(randomRoomCode(), true)
}

async function share () {
  const url = shareLink()
  if (navigator.share) {
    try { await navigator.share({ title: 'Sodoku', text: 'Solve this sudoku with me', url }) } catch { /* cancelled */ }
    return
  }
  await navigator.clipboard.writeText(url)
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
}
</script>

<template>
  <main class="app">
    <nav class="toolbar">
      <select :value="state.difficulty" aria-label="Difficulty" :disabled="state.generating" @change="changeDifficulty">
        <option v-for="(d, key) in DIFFICULTIES" :key="key" :value="key">{{ d.label }}</option>
      </select>
      <button type="button" :disabled="state.generating" @click="startNewGame">
        {{ state.generating ? 'Generating…' : 'New Game' }}
      </button>
      <button type="button" @click="resetBoard">Reset</button>
      <button v-if="!room.code" type="button" @click="playTogether">Play together</button>
    </nav>

    <div v-if="room.code" class="room">
      <span>
        Room <strong>{{ room.code }}</strong> ·
        {{ room.peers.length ? `${room.peers.length + 1} players` : 'waiting for players…' }}
      </span>
      <button type="button" @click="share">{{ copied ? 'Link copied' : 'Share link' }}</button>
      <button type="button" @click="leave">Leave</button>
    </div>
    <p v-if="room.error" class="room-error">{{ room.error }}</p>

    <p class="status" aria-live="polite">
      <strong v-if="isVictory" class="victory">VICTORY</strong>
      <span v-else-if="state.level">{{ gradeLabel(state.level, state.editable.filter(e => !e).length) }}</span>
    </p>
    <SudokuBoard v-if="!state.loading" />
  </main>
</template>
