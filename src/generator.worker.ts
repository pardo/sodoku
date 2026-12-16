import { generatePuzzle, type Difficulty } from './sudoku'

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Difficulty>) => void) | null
  postMessage: (message: unknown) => void
}

scope.onmessage = event => scope.postMessage(generatePuzzle(event.data))
