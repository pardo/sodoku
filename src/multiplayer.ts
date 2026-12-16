import { ref as vueRef, watch } from 'vue'
import type { Database, Unsubscribe } from 'firebase/database'
import { deserialize, serialize, state } from './store'

/**
 * Real-time co-op over Firebase Realtime Database.
 * Enabled only when VITE_FIREBASE_DATABASE_URL is set at build time; the SDK is
 * loaded on demand so it stays out of the main bundle.
 */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL
}

export const multiplayerEnabled = Boolean(config.databaseURL)
export const matchName = vueRef<string | null>(null)

const playerId = (() => {
  let id = localStorage.getItem('soduku')
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem('soduku', id)
  }
  return id
})()

let db: Database | null = null
let unsubscribers: Unsubscribe[] = []
let lastSynced: string | null = null
let sendPosition: ((index: number) => void) | null = null

async function database () {
  if (!db) {
    const [{ initializeApp }, { getDatabase }] = await Promise.all([
      import('firebase/app'),
      import('firebase/database')
    ])
    db = getDatabase(initializeApp(config))
  }
  return db
}

function throttle<T extends unknown[]> (fn: (...args: T) => void, wait: number) {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pending: T | null = null
  return (...args: T) => {
    pending = args
    if (timer) return
    fn(...args)
    pending = null
    timer = setTimeout(function flush () {
      timer = null
      if (pending) {
        fn(...pending)
        pending = null
        timer = setTimeout(flush, wait)
      }
    }, wait)
  }
}

export async function connect (name: string) {
  disconnect()
  state.loading = true
  const { ref, get, set, onValue, onDisconnect } = await import('firebase/database')
  const database_ = await database()
  const matchRef = ref(database_, `matchs/${name}`)
  const positionsRef = ref(database_, `positions/${name}`)
  const myPositionRef = ref(database_, `positions/${name}/${playerId}`)
  try {
    const existing = (await get(matchRef)).val()
    if (typeof existing === 'string') {
      try { deserialize(existing) } catch { /* keep current board */ }
    }
    lastSynced = existing
    matchName.value = name
    sendPosition = throttle((index: number) => { set(myPositionRef, index) }, 500)
    onDisconnect(myPositionRef).remove()
    set(myPositionRef, state.hoveredIndex)
    unsubscribers = [
      onValue(matchRef, snapshot => {
        const value = snapshot.val()
        if (typeof value === 'string' && value !== serialize()) {
          lastSynced = value
          try { deserialize(value) } catch { /* ignore malformed remote state */ }
        }
      }),
      onValue(positionsRef, snapshot => {
        const positions = { ...(snapshot.val() ?? {}) } as Record<string, number>
        delete positions[playerId]
        state.remoteHovered = positions
      })
    ]
  } finally {
    state.loading = false
  }
  await sync()
}

export function disconnect () {
  unsubscribers.forEach(unsubscribe => unsubscribe())
  unsubscribers = []
  sendPosition = null
  matchName.value = null
  lastSynced = null
  state.remoteHovered = {}
}

/** Pushes the local board to the match, if connected and it changed. */
export async function sync () {
  if (!matchName.value || !db || state.loading) return
  const current = serialize()
  if (current === lastSynced) return
  lastSynced = current
  const { ref, set } = await import('firebase/database')
  await set(ref(db, `matchs/${matchName.value}`), current)
}

watch(() => state.hoveredIndex, index => sendPosition?.(index))
