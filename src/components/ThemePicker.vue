<script setup lang="ts">
import { ref } from 'vue'
import { THEMES, themeId, themeVars } from '../themes'

const dialog = ref<HTMLDialogElement>()

// A tiny 3×3 board: given digits, entered digits, the selected cell and its row highlight.
const PREVIEW = [
  { d: 5, c: 'given' }, { d: 3, c: '' }, { d: null, c: '' },
  { d: 8, c: 'given related' }, { d: 7, c: 'selected' }, { d: 1, c: 'related' },
  { d: null, c: '' }, { d: 2, c: 'given' }, { d: 9, c: '' }
]

function open () {
  dialog.value?.showModal()
  // Bring the current theme into view on small screens.
  dialog.value?.querySelector('.theme-option.current')?.scrollIntoView({ block: 'nearest' })
}

function close () {
  dialog.value?.close()
}

// Clicking the backdrop (the dialog element itself, outside the sheet) closes it.
function onDialogClick (event: MouseEvent) {
  if (event.target === dialog.value) close()
}
</script>

<template>
  <button type="button" class="theme-button" aria-haspopup="dialog" @click="open">
    <span class="theme-dot" aria-hidden="true" />
    Theme
  </button>

  <Teleport to="body">
  <dialog ref="dialog" class="theme-dialog" aria-labelledby="theme-title" @click="onDialogClick">
    <div class="theme-sheet">
      <header>
        <h2 id="theme-title">Color theme</h2>
        <button type="button" class="theme-done" @click="close">Done</button>
      </header>
      <div class="theme-grid" role="radiogroup" aria-labelledby="theme-title">
        <button
          v-for="(theme, id) in THEMES"
          :key="id"
          type="button"
          role="radio"
          class="theme-option"
          :class="{ current: id === themeId }"
          :aria-checked="id === themeId"
          :style="themeVars(theme)"
          @click="themeId = id"
        >
          <span class="mini-board" aria-hidden="true">
            <span v-for="(cell, i) in PREVIEW" :key="i" class="mini-cell" :class="cell.c">{{ cell.d ?? '' }}</span>
          </span>
          <span class="theme-name">{{ theme.name }}</span>
        </button>
      </div>
    </div>
  </dialog>
  </Teleport>
</template>
