import { invoke } from '@tauri-apps/api/core'
import { isTauri, mockInvoke } from '../mock-tauri'

export interface PlainTextPasteTarget {
  contains: (element: Element | null) => boolean
  insert: (text: string) => boolean
  isConnected: () => boolean
}

let activePasteTarget: PlainTextPasteTarget | null = null

function activeHTMLElement(): HTMLElement | null {
  const active = document.activeElement
  return active instanceof HTMLElement ? active : null
}

function isCommandPaletteElement(element: Element | null): boolean {
  return Boolean(element?.closest('[data-command-palette="true"]'))
}

function isUsableTarget(target: PlainTextPasteTarget | null): target is PlainTextPasteTarget {
  return Boolean(target?.isConnected())
}

function inputEvent(text: string): Event {
  if (typeof InputEvent === 'function') {
    return new InputEvent('input', {
      bubbles: true,
      cancelable: false,
      data: text,
      inputType: 'insertText',
    })
  }

  return new Event('input', { bubbles: true })
}

function isPlainTextInput(element: HTMLInputElement): boolean {
  const plainTextTypes = new Set([
    '',
    'email',
    'password',
    'search',
    'tel',
    'text',
    'url',
  ])

  return plainTextTypes.has(element.type)
}

function isWritableTextControl(element: HTMLInputElement | HTMLTextAreaElement): boolean {
  if (element.readOnly || element.disabled) return false
  if (element instanceof HTMLTextAreaElement) return true
  return isPlainTextInput(element)
}

function textControlSelection(element: HTMLInputElement | HTMLTextAreaElement): [number, number] {
  const start = element.selectionStart ?? element.value.length
  return [start, element.selectionEnd ?? start]
}

function insertIntoTextControl(element: HTMLInputElement | HTMLTextAreaElement, text: string): boolean {
  if (!isWritableTextControl(element)) return false
  const [start, end] = textControlSelection(element)
  element.setRangeText(text, start, end, 'end')
  element.dispatchEvent(inputEvent(text))
  return true
}

function insertIntoContentEditable(element: HTMLElement, text: string): boolean {
  if (!element.isContentEditable && !element.closest('[contenteditable="true"]')) return false

  const queryCommandSupported = Reflect.get(document, 'queryCommandSupported') as ((commandId: string) => boolean) | undefined
  if (queryCommandSupported?.call(document, 'insertText') && document.execCommand('insertText', false, text)) {
    return true
  }

  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return false

  const range = selection.getRangeAt(0)
  range.deleteContents()
  range.insertNode(document.createTextNode(text))
  range.collapse(false)
  selection.removeAllRanges()
  selection.addRange(range)
  element.dispatchEvent(inputEvent(text))
  return true
}

function isEditableHTMLElementForPlainTextPaste(element: HTMLElement | null): boolean {
  if (!element || isCommandPaletteElement(element)) return false
  return (element instanceof HTMLInputElement && isPlainTextInput(element))
    || element instanceof HTMLTextAreaElement
    || element.isContentEditable
    || element.closest('[contenteditable="true"]') !== null
}

function currentPasteTarget(): PlainTextPasteTarget | null {
  return isUsableTarget(activePasteTarget) ? activePasteTarget : null
}

function insertIntoContainedTarget(
  target: PlainTextPasteTarget | null,
  element: HTMLElement | null,
  text: string,
): boolean {
  return Boolean(target?.contains(element) && target.insert(text))
}

function shouldUseLastPasteTarget(element: HTMLElement | null): boolean {
  if (!element) return true
  if (isCommandPaletteElement(element)) return true
  return !isEditableHTMLElementForPlainTextPaste(element)
}

function insertIntoLastTarget(
  target: PlainTextPasteTarget | null,
  element: HTMLElement | null,
  text: string,
): boolean {
  if (!target || !shouldUseLastPasteTarget(element)) return false
  return target.insert(text)
}

export function registerPlainTextPasteTarget(target: PlainTextPasteTarget): () => void {
  activePasteTarget = target

  return () => {
    if (activePasteTarget === target) {
      activePasteTarget = null
    }
  }
}

export function activatePlainTextPasteTarget(target: PlainTextPasteTarget): void {
  activePasteTarget = target
}

export function insertPlainTextFromClipboardText(text: string): boolean {
  if (text.length === 0) return false

  const currentElement = activeHTMLElement()
  const target = currentPasteTarget()

  return insertIntoContainedTarget(target, currentElement, text)
    || insertIntoFocusedEditable(text, currentElement)
    || insertIntoLastTarget(target, currentElement, text)
}

async function readClipboardText(): Promise<string> {
  if (isTauri()) {
    return invoke<string>('read_text_from_clipboard')
  }

  const clipboard = Reflect.get(navigator, 'clipboard') as Clipboard | undefined
  if (clipboard && typeof clipboard.readText === 'function') {
    return clipboard.readText()
  }

  return mockInvoke<string>('read_text_from_clipboard')
}

export async function requestPlainTextPaste(): Promise<boolean> {
  const text = await readClipboardText()
  return insertPlainTextFromClipboardText(text)
}

function insertIntoFocusedEditable(text: string, element: HTMLElement | null): boolean {
  if (!element || isCommandPaletteElement(element)) return false
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return insertIntoTextControl(element, text)
  }
  return insertIntoContentEditable(element, text)
}
