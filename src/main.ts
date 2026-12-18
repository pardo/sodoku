import { createApp, watch } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import { deserialize, newGame, serialize, state } from './store'
import { join, roomFromUrl } from './multiplayer'
import './themes'
import './effects'
import './ambient'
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

createApp(App).use(router).mount('#app')

async function start () {
  await router.isReady()
  const saved = router.currentRoute.value.params.state
  let loaded = false
  if (typeof saved === 'string' && saved) {
    try {
      deserialize(saved)
      loaded = true
    } catch { /* fall back to a new game */ }
  }
  if (!loaded) await newGame()
  state.loading = false

  // Keep the URL in step with the board, so it can be bookmarked or shared.
  watch(() => [state.board, state.notes], () => {
    router.replace({ name: 'home-with-state', params: { state: serialize() } })
  }, { deep: true })

  // Load a share link pasted into an already open tab.
  watch(() => router.currentRoute.value.params.state, link => {
    if (typeof link !== 'string' || link === serialize()) return
    try { deserialize(link) } catch { /* ignore malformed links */ }
  })

  // Opened a "play together" link: join the room and pick up its board.
  const code = roomFromUrl()
  if (code) join(code, false)
}

start()
