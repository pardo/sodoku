import { createApp, watch } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import { deserialize, newGame, serialize, state } from './store'
import { sync } from './multiplayer'
import './style.scss'

// The app has a single screen; routes only carry the board state.
const Empty = { render: () => null }

// Hash history keeps old share links (https://…/sodoku/#/s/<state>) working on GitHub Pages.
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: Empty },
    { path: '/s/:state', name: 'home-with-state', component: Empty }
  ]
})

const app = createApp(App).use(router)

router.isReady().then(() => {
  const saved = router.currentRoute.value.params.state
  try {
    if (typeof saved === 'string' && saved) deserialize(saved)
    else newGame()
  } catch {
    newGame()
  }
  state.loading = false

  // Keep the URL (shareable) and the multiplayer match in step with the board.
  watch(() => [state.board, state.marks], () => {
    if (state.loading) return
    router.replace({ name: 'home-with-state', params: { state: serialize() } })
    sync()
  }, { deep: true })

  // Load a share link pasted into an already open tab.
  watch(() => router.currentRoute.value.params.state, saved => {
    if (typeof saved !== 'string' || saved === serialize()) return
    try { deserialize(saved) } catch { /* ignore malformed links */ }
  })
})

app.mount('#app')
