import { generate, type Difficulty } from './engine/generate'
import type { VariantId } from './engine/variants'

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<{ id: number, variant: VariantId, difficulty: Difficulty }>) => void) | null
  postMessage: (message: unknown) => void
}

scope.onmessage = ({ data }) => scope.postMessage({ id: data.id, puzzle: generate(data.variant, data.difficulty) })
