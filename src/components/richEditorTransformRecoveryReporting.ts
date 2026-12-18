import {
  classifyRichEditorRecoveryError,
  type RichEditorTransformRecoveryReason,
} from './richEditorRecoveryClassifier'

// Classifying and reporting a recovered transform error needs no editor code, so the app shell
// can use it without pulling BlockNote into its first chunk (TOL-206).

export function richEditorTransformRecoveryErrorReason(error: unknown): RichEditorTransformRecoveryReason | null {
  return classifyRichEditorRecoveryError(error, 'transform')
}

export function isRecoverableEditorTransformError(error: unknown): boolean {
  return richEditorTransformRecoveryErrorReason(error) !== null
}

export function reportRecoveredEditorTransformError(error: unknown): void {
  console.warn('[editor] Recovered rich-editor transform error:', error)
}
