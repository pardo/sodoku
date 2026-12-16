<script setup lang="ts">
import SudokuBoard from './components/SudokuBoard.vue'
import { isVictory, newGame, resetBoard, state } from './store'
import { connect, disconnect, matchName, multiplayerEnabled } from './multiplayer'

window.addEventListener('keydown', event => {
  if (event.key === 'Escape') state.pickerIndex = null
})

function startNewGame () {
  if (state.loading) return
  if (matchName.value) disconnect()
  newGame()
}

function askAndConnect () {
  const name = (window.prompt('Match name?') ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
  if (name) connect(name)
}
</script>

<template>
  <main class="app">
    <nav class="toolbar">
      <template v-if="multiplayerEnabled">
        <button v-if="!matchName" type="button" @click="askAndConnect">Connect</button>
        <button v-else type="button" @click="disconnect">Disconnect ({{ matchName }})</button>
      </template>
      <button type="button" @click="startNewGame">New Game</button>
      <button type="button" @click="resetBoard">Reset</button>
    </nav>
    <p class="victory" :class="{ visible: isVictory }" aria-live="polite">
      {{ isVictory ? 'VICTORY' : '' }}
    </p>
    <SudokuBoard v-if="!state.loading" />
  </main>
</template>
