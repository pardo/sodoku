import { ref, watch } from 'vue'

export interface Theme {
  name: string
  /** Dark themes highlight with white tints, light themes with black ones. */
  dark: boolean
  /** Page background. */
  bg: string
  /** Thick lines between boxes. */
  border: string
  /** Thin lines between cells. */
  line: string
  /** Cells the player fills in. */
  cell: string
  /** Cells given by the puzzle. */
  given: string
  /** Given digits and interface text. */
  text: string
  /** Digits and notes entered by the player. */
  entered: string
  /** Background and text of the selected cell. */
  select: string
  selectText: string
  /** Other players' cursors. */
  remote: string
  /** Conflicting digits, on a normal and on the selected cell. */
  error: string
  errorSel: string
  /** Highlight for cells holding the selected digit. */
  same: string
}

export const THEMES: Record<string, Theme> = {
  crimson: { name: 'Crimson', dark: true, bg: '#3c1b20', border: '#140a0c', line: '#5e242d', cell: '#cb392d', given: '#8c271f', text: '#dbdbdb', entered: '#fff1c9', select: '#dbdbdb', selectText: '#ae2230', remote: '#7fd1ff', error: '#ff5a6a', errorSel: '#ff0b26', same: '#ffd678' },
  midnight: { name: 'Midnight', dark: true, bg: '#0f1626', border: '#05080f', line: '#22304d', cell: '#1e2b47', given: '#141e33', text: '#c9d3e6', entered: '#7cc4ff', select: '#7cc4ff', selectText: '#0f1626', remote: '#ffcf5c', error: '#ff6b7a', errorSel: '#b0001a', same: '#7cc4ff' },
  forest: { name: 'Forest', dark: true, bg: '#14241a', border: '#08110b', line: '#2b4a34', cell: '#2f5e3d', given: '#1f3f29', text: '#d6e5d3', entered: '#f3ffb5', select: '#d6e5d3', selectText: '#1f5e33', remote: '#ffb36b', error: '#ff7a7a', errorSel: '#c0001c', same: '#f3ffb5' },
  ocean: { name: 'Ocean', dark: true, bg: '#052a33', border: '#011419', line: '#0f4c5c', cell: '#137a8c', given: '#0d5563', text: '#dff6f8', entered: '#fff3b0', select: '#dff6f8', selectText: '#0b5a68', remote: '#ff9e7a', error: '#ff7b8a', errorSel: '#d1002a', same: '#fff3b0' },
  nightshade: { name: 'Nightshade', dark: true, bg: '#1e1b2e', border: '#0d0b16', line: '#3a3358', cell: '#3d3566', given: '#2a2447', text: '#e2dcff', entered: '#ff9ee6', select: '#e2dcff', selectText: '#4b3b8f', remote: '#8ff0c0', error: '#ff6b81', errorSel: '#d1002a', same: '#ff9ee6' },
  sunset: { name: 'Sunset', dark: true, bg: '#2b1530', border: '#140814', line: '#5a2a4a', cell: '#c4506a', given: '#8a3352', text: '#ffe3d6', entered: '#ffd166', select: '#ffe3d6', selectText: '#a3304f', remote: '#7fe0ff', error: '#ff9fb0', errorSel: '#d1002a', same: '#ffd166' },
  amber: { name: 'Amber CRT', dark: true, bg: '#0d0a00', border: '#000000', line: '#3a2c00', cell: '#2a2100', given: '#151000', text: '#ffb000', entered: '#ffe08a', select: '#ffb000', selectText: '#1a1300', remote: '#5cf2ff', error: '#ff5c39', errorSel: '#8a0000', same: '#ffb000' },
  phosphor: { name: 'Phosphor', dark: true, bg: '#000a03', border: '#000000', line: '#003b12', cell: '#00240c', given: '#001405', text: '#33ff77', entered: '#c4ffd6', select: '#33ff77', selectText: '#001405', remote: '#ff5ce1', error: '#ff4d4d', errorSel: '#9b0000', same: '#33ff77' },
  espresso: { name: 'Espresso', dark: true, bg: '#2a1e17', border: '#140d09', line: '#4d3a2e', cell: '#6f4e37', given: '#4b3427', text: '#f1e3d3', entered: '#ffd8a8', select: '#f1e3d3', selectText: '#6f4e37', remote: '#8fd3ff', error: '#ff8a80', errorSel: '#c62828', same: '#ffd8a8' },
  slate: { name: 'Slate', dark: true, bg: '#1c1f24', border: '#0b0c0e', line: '#353a42', cell: '#3a3f47', given: '#2a2e34', text: '#d0d4da', entered: '#9ecbff', select: '#d0d4da', selectText: '#2a2e34', remote: '#ffc66d', error: '#ff7b72', errorSel: '#cf222e', same: '#9ecbff' },
  synthwave: { name: 'Synthwave', dark: true, bg: '#12002b', border: '#05000f', line: '#3d0a6b', cell: '#2a0a52', given: '#1a0538', text: '#f0e6ff', entered: '#00f0ff', select: '#ff2fd0', selectText: '#12002b', remote: '#fff200', error: '#ff4f6b', errorSel: '#fff200', same: '#00f0ff' },
  fjord: { name: 'Fjord', dark: true, bg: '#2e3440', border: '#1f232b', line: '#4c566a', cell: '#434c5e', given: '#3b4252', text: '#d8dee9', entered: '#88c0d0', select: '#88c0d0', selectText: '#2e3440', remote: '#ebcb8b', error: '#f08c95', errorSel: '#8f1d2a', same: '#88c0d0' },
  ember: { name: 'Ember', dark: true, bg: '#1a0a05', border: '#0a0402', line: '#4a1c0c', cell: '#8a2a0a', given: '#5c1d08', text: '#ffd9b3', entered: '#ffe066', select: '#ffb347', selectText: '#3a1004', remote: '#7ae0ff', error: '#ff8a8a', errorSel: '#b00000', same: '#ffe066' },
  contrast: { name: 'High Contrast', dark: true, bg: '#000000', border: '#ffffff', line: '#7a7a7a', cell: '#000000', given: '#262626', text: '#ffffff', entered: '#ffff00', select: '#ffff00', selectText: '#000000', remote: '#00ffff', error: '#ff3b3b', errorSel: '#c00000', same: '#ffff00' },
  paper: { name: 'Paper', dark: false, bg: '#f4f1ea', border: '#2b2b2b', line: '#b8b2a6', cell: '#ffffff', given: '#e9e4d8', text: '#1f1f1f', entered: '#2457c5', select: '#2457c5', selectText: '#ffffff', remote: '#e0731b', error: '#d0021b', errorSel: '#ffd0d6', same: '#ffd35c' },
  mint: { name: 'Mint', dark: false, bg: '#e6f4ee', border: '#1d4d3b', line: '#a6cfbe', cell: '#f7fffb', given: '#d2ebe0', text: '#163d2f', entered: '#0f8a5f', select: '#0f8a5f', selectText: '#ffffff', remote: '#d9480f', error: '#d6336c', errorSel: '#ffd6e2', same: '#8ce99a' },
  sakura: { name: 'Sakura', dark: false, bg: '#fdeef3', border: '#7a2e4a', line: '#f0bfd0', cell: '#fffafc', given: '#f9dde7', text: '#4a1d2e', entered: '#c2255c', select: '#c2255c', selectText: '#ffffff', remote: '#1c7ed6', error: '#e8590c', errorSel: '#ffe8cc', same: '#fcc2d7' },
  sky: { name: 'Sky', dark: false, bg: '#e7f1fb', border: '#1b3a5c', line: '#b3cde6', cell: '#ffffff', given: '#dbe8f5', text: '#1b2b3c', entered: '#1c7ed6', select: '#1c7ed6', selectText: '#ffffff', remote: '#f08c00', error: '#e03131', errorSel: '#ffe3e3', same: '#ffe066' },
  lavender: { name: 'Lavender', dark: false, bg: '#efeaf8', border: '#3b2a66', line: '#cbbfe6', cell: '#fbf9ff', given: '#e3dbf3', text: '#2a2046', entered: '#7048e8', select: '#7048e8', selectText: '#ffffff', remote: '#0ca678', error: '#e03131', errorSel: '#ffe3e3', same: '#b197fc' },
  desert: { name: 'Desert', dark: false, bg: '#efe2c8', border: '#5a3e1b', line: '#d4bc8f', cell: '#fbf3e2', given: '#ead8b4', text: '#3d2a12', entered: '#b35c00', select: '#b35c00', selectText: '#ffffff', remote: '#1971c2', error: '#c92a2a', errorSel: '#ffe3e3', same: '#ffc078' }
}

export const DEFAULT_THEME = 'crimson'
const STORAGE_KEY = 'sodoku-theme'

/** The theme's colours as CSS custom properties, for the page or for a preview. */
export function themeVars (t: Theme): Record<string, string> {
  const tint = t.dark ? '255 255 255' : '0 0 0'
  return {
    '--bg': t.bg,
    '--border': t.border,
    '--line': t.line,
    '--cell-bg': t.cell,
    '--given': t.given,
    '--text': t.text,
    '--entered': t.entered,
    '--select': t.select,
    '--select-text': t.selectText,
    '--remote': t.remote,
    '--error': t.error,
    '--error-sel': t.errorSel,
    '--same': `color-mix(in srgb, ${t.same} ${t.dark ? 30 : 45}%, transparent)`,
    '--match': `color-mix(in srgb, ${t.same} ${t.dark ? 55 : 70}%, transparent)`,
    '--related': `rgb(${tint} / ${t.dark ? 0.1 : 0.06})`,
    '--hover': `rgb(${tint} / ${t.dark ? 0.18 : 0.1})`,
    '--soft': `rgb(${tint} / ${t.dark ? 0.08 : 0.06})`,
    '--soft-active': `rgb(${tint} / ${t.dark ? 0.2 : 0.14})`,
    '--error-tint': t.dark ? 'rgb(0 0 0 / 0.4)' : `color-mix(in srgb, ${t.error} 18%, transparent)`,
    '--shadow': t.dark ? '#000' : 'transparent'
  }
}

function load (): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && saved in THEMES) return saved
  } catch { /* storage unavailable */ }
  return DEFAULT_THEME
}

export const themeId = ref(load())

function apply (id: string) {
  const theme = THEMES[id] ?? THEMES[DEFAULT_THEME]
  const root = document.documentElement
  for (const [key, value] of Object.entries(themeVars(theme))) root.style.setProperty(key, value)
  root.style.colorScheme = theme.dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.bg)
  try { localStorage.setItem(STORAGE_KEY, id) } catch { /* storage unavailable */ }
}

watch(themeId, apply, { immediate: true })
