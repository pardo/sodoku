<script setup lang="ts">
import { ref, watch } from 'vue'
import SudokuBoard from './components/SudokuBoard.vue'
import NumberPad from './components/NumberPad.vue'
import ThemePicker from './components/ThemePicker.vue'
import { soundOn } from './sound'
import VictoryCard from './components/VictoryCard.vue'
import { celebrating, explode, restore } from './victory'
import { erase, input, isVictory, moveSelection, newGame, resetBoard, state, undo } from './store'
import { DIFFICULTIES, gradeLabel, type Difficulty } from './sudoku'
import { join, leave, randomRoomCode, room, shareLink } from './multiplayer'

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1]
}

// Keyboard: arrows move, 1-9 enter (Shift or Alt for a note), Backspace erases,
// N toggles notes, Ctrl/Cmd+Z undoes, Escape deselects.
window.addEventListener('keydown', event => {
  if (event.target instanceof Element && event.target.closest('select, input')) return
  const digit = /^Digit([1-9])$/.exec(event.code)?.[1] ?? /^Numpad([1-9])$/.exec(event.code)?.[1]
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') undo()
  else if (event.ctrlKey || event.metaKey) return
  else if (digit) input(Number(digit), state.noteMode !== (event.shiftKey || event.altKey))
  else if (ARROWS[event.key]) moveSelection(...ARROWS[event.key])
  else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') erase()
  else if (event.key.toLowerCase() === 'n') state.noteMode = !state.noteMode
  else if (event.key === 'Escape') state.selected = null
  else return
  event.preventDefault()
})

// Solving the puzzle blows the page apart; leaving the solved state puts it back.
watch(isVictory, won => {
  if (!won) return restore()
  state.selected = null
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  explode()
}, { flush: 'post' })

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
      <ThemePicker />
      <button type="button" class="sound-toggle" :aria-pressed="soundOn" :title="soundOn ? 'Mute sound and vibration' : 'Turn on sound and vibration'" @click="soundOn = !soundOn">
        <span aria-hidden="true">{{ soundOn ? '🔊' : '🔇' }}</span> Sound
      </button>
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
      <strong v-if="celebrating" class="victory">VICTORY</strong>
      <span v-else-if="state.level && !isVictory">{{ gradeLabel(state.level, state.editable.filter(e => !e).length) }}</span>
    </p>
    <template v-if="!state.loading">
      <SudokuBoard />
      <VictoryCard v-if="celebrating" />
      <NumberPad v-else />
    </template>
  </main>
</template>
