<script setup lang="ts">
const props = defineProps<{ disabled: (number | null)[] }>()
const emit = defineEmits<{ selected: [number: number] }>()

function select (n: number) {
  if (!props.disabled.includes(n)) emit('selected', n)
}
</script>

<template>
  <div class="cell picker">
    <button
      v-for="n in 9"
      :key="n"
      type="button"
      class="mark"
      :class="{ disabled: disabled.includes(n) }"
      @click="select(n)"
    >{{ n }}</button>
  </div>
</template>
