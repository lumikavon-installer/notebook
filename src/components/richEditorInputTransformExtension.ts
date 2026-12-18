import { createArrowLigatureInputTransform } from './arrowLigaturesExtension'
import { createMarkdownHighlightInputTransform } from './markdownHighlightInputExtension'
import { createMathInputTransform } from './mathInputExtension'
import { createRichEditorInputTransformExtension } from './richEditorInputTransform'
import { createWikilinkInputTransform } from './wikilinkInputExtension'

export const createRichEditorMarkdownInputTransformExtension = createRichEditorInputTransformExtension({
  createTransforms: () => [
    createArrowLigatureInputTransform(),
    createMarkdownHighlightInputTransform(),
    createMathInputTransform(),
    createWikilinkInputTransform(),
  ],
  key: 'richEditorMarkdownInputTransform',
})
