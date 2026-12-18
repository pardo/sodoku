import { reactive, watch } from 'vue'
import type { MessageAction, Room } from 'trystero'
import { deserialize, gameEvent, localChangeListeners, rules, serialize, setNotes, setNumber, state, type Cell, type LocalChange } from './store'

/**
 * Real-time co-op, peer to peer over WebRTC (Trystero, signalling through public
 * Nostr relays): no server or API keys. Players share a `?room=CODE` link.
 *
 * Messages:
 *   hello  {board, synced}  sent to every peer that joins. A player who opened a
 *          room link (not yet synced) adopts the board of one who is. When both
 *          sides are synced and differ (e.g. after a dropped connection), the peer
 *          with the lower id wins, so everyone ends up on the same board.
 *   state  {board}          the whole board was replaced (new game or reset)
 *   cell   {i, v}           a number was set or cleared
 *   notes  {i, m}           a cell's notes changed (m: mask, bit d-1 = digit d)
 *   cursor {i}              the cell this player has selected (-1 for none)
 */
type Message =
  | { t: 'hello', board: string, synced: boolean }
  | { t: 'state', board: string }
  | { t: 'cell', i: number, v: Cell }
  | { t: 'notes', i: number, m: number }
  | { t: 'cursor', i: number }

// Bump when the messages change, so old and new versions never share a room.
// v3: boards carry their variant and clues (engine/format.ts).
const APP_ID = 'pardo-sodoku-v3'
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export const room = reactive({
  code: null as string | null,
  peers: [] as string[],
  error: null as string | null
})

let current: { room: Room, action: MessageAction<Message>, selfId: string } | null = null
let synced = false

export function randomRoomCode (n = 5): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), b => ALPHABET[b % ALPHABET.length]).join('')
}

/** The `?room=` code in the page URL, if any. */
export function roomFromUrl (): string | null {
  const code = new URLSearchParams(location.search).get('room')?.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return code || null
}

function setUrlRoom (code: string | null) {
  const url = new URL(location.href)
  if (code) url.searchParams.set('room', code)
  else url.searchParams.delete('room')
  history.replaceState(history.state, '', url)
}

export function shareLink (): string {
  const url = new URL(location.href)
  url.hash = ''
  return url.toString()
}

const isCell = (v: unknown): v is Cell => v === null || (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= rules.value.size)
const isIndex = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < state.board.length

function adopt (board: unknown) {
  if (typeof board !== 'string' || board === serialize()) return
  try { deserialize(board) } catch { /* ignore malformed boards */ }
}

function receive (msg: Message, peerId: string) {
  if (!current || !msg || typeof msg !== 'object') return
  switch (msg.t) {
    case 'hello':
      if ((!synced && msg.synced) || (synced === Boolean(msg.synced) && peerId < current.selfId)) adopt(msg.board)
      synced = true
      return
    case 'state':
      synced = true
      return adopt(msg.board)
    case 'cell':
      if (isIndex(msg.i) && isCell(msg.v)) {
        const placed = msg.v !== null && state.board[msg.i] !== msg.v && state.editable[msg.i]
        setNumber(msg.i, msg.v, true)
        if (placed && msg.v !== null) gameEvent({ t: 'place', i: msg.i, d: msg.v, remote: true })
      }
      return
    case 'notes':
      if (isIndex(msg.i) && Number.isInteger(msg.m)) setNotes(msg.i, msg.m, true)
      return
    case 'cursor': {
      const { [peerId]: _, ...others } = state.remoteSelected
      state.remoteSelected = isIndex(msg.i) ? { ...others, [peerId]: msg.i } : others
    }
  }
}

function forward (change: LocalChange) {
  if (!current) return
  current.action.send(change.t === 'state' ? { t: 'state', board: serialize() } : change)
}

/**
 * Joins a room. `host` is true for the player who created it: their board is the
 * one others adopt.
 */
export async function join (code: string, host: boolean) {
  leave()
  room.error = null
  // Trystero needs WebCrypto, which browsers only enable on https or localhost.
  if (!window.isSecureContext) {
    room.error = 'Playing together needs the https version of this page.'
    return
  }
  try {
    // Loaded on demand: most players never open a room.
    const { joinRoom } = await import('trystero')
    const r = joinRoom({ appId: APP_ID }, code)
    const action = r.makeAction<Message>('msg')
    const joined = { room: r, action, selfId: '' }
    current = joined
    synced = host
    room.code = code
    setUrlRoom(code)
    action.onMessage((msg, context) => receive(msg, context.peerId))
    r.onPeerJoin(({ peerId }) => {
      if (!room.peers.includes(peerId)) room.peers.push(peerId)
      action.send({ t: 'hello', board: serialize(), synced })
      action.send({ t: 'cursor', i: state.selected ?? -1 })
    })
    r.onPeerLeave(({ peerId }) => {
      room.peers = room.peers.filter(p => p !== peerId)
      const { [peerId]: _, ...rest } = state.remoteSelected
      state.remoteSelected = rest
    })
    localChangeListeners.add(forward)
    joined.selfId = (await r.getSelf()).peerId
  } catch (err) {
    leave()
    room.error = `Could not open the room: ${(err as Error).message}`
  }
}

export function leave () {
  localChangeListeners.delete(forward)
  current?.room.leave()
  current = null
  room.code = null
  room.peers = []
  state.remoteSelected = {}
  setUrlRoom(null)
}

let lastCursor = 0
let cursorTimer: ReturnType<typeof setTimeout> | null = null

// Share which cell this player has selected, at most a few times per second.
watch(() => state.selected, () => {
  if (!current || cursorTimer) return
  const send = () => {
    cursorTimer = null
    lastCursor = Date.now()
    current?.action.send({ t: 'cursor', i: state.selected ?? -1 })
  }
  const wait = Math.max(0, 150 - (Date.now() - lastCursor))
  cursorTimer = setTimeout(send, wait)
})
