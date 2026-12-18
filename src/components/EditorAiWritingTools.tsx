import type { useCreateBlockNote } from '@blocknote/react'
import { EditorView } from '@codemirror/view'
import { Sparkle } from '@phosphor-icons/react'
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { useSharedReadOnly } from '../hooks/useVaultAccess'
import type { resolveAiTarget } from '../lib/aiTargets'
import { translate, type AppLocale } from '../lib/i18n'
import { titledAiNoteMarkdown, type AiNoteWritingMode } from '../utils/aiNoteWriting'
import { extractH1TitleFromContent } from '../utils/noteTitle'
import { AiNoteWritingDialog } from './AiNoteWritingDialog'
import { EditorAiWritingActions } from './editorAiWritingActions'
import {
  aiNoteEditorSelectionPoint,
  captureRawAiNoteEditor,
  captureRichAiNoteEditor,
  type AiNoteEditorSnapshot,
} from './aiNoteEditorSelection'

type WritingTarget = ReturnType<typeof resolveAiTarget>

export interface EditorAiWritingToolsProps {
  children: ReactNode
  scopeRef: RefObject<HTMLDivElement | null>
  editor: ReturnType<typeof useCreateBlockNote>
  path: string | null
  rawMode: boolean
  target?: WritingTarget
  vaultPath?: string
  vaultPaths?: string[]
  locale: AppLocale
  flushContent: (path: string) => void
  renameFilename?: (path: string, stem: string) => void | boolean | Promise<void | boolean>
  nameGeneratedNote?: (path: string, title: string) => void | Promise<void>
}

interface WritingSession {
  path: string
  rawMode: boolean
  mode: AiNoteWritingMode
  target: WritingTarget
  snapshot: AiNoteEditorSnapshot
}

function rawEditorView(scope: HTMLDivElement | null): EditorView | null {
  const element = scope?.querySelector<HTMLElement>('.raw-editor-codemirror .cm-editor')
  return element ? EditorView.findFromDOM(element) : null
}

function isQuickInsertShortcut(event: KeyboardEvent, scope: HTMLDivElement | null): boolean {
  if (event.defaultPrevented || event.isComposing || event.repeat || !event.ctrlKey
    || event.metaKey || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'i') return false
  if (document.querySelector('[role="dialog"][aria-modal="true"]')) return false
  const target = event.target
  if (target instanceof Element && target.closest('input, textarea, select')) return false
  return target === document.body || (target instanceof Node && scope?.contains(target) === true)
}

function hasNoNoteBody(markdown: string): boolean {
  const body = markdown.trim()
  return body === '' || body === '#'
}

interface SelectionPoint {
  path: string
  left: number
  top: number
}

function useSelectionPoint(
  options: Pick<EditorAiWritingToolsProps, 'editor' | 'path' | 'rawMode' | 'scopeRef'>,
  visible: boolean,
  buttonRef: RefObject<HTMLButtonElement | null>,
) {
  const [point, setPoint] = useState<SelectionPoint | null>(null)
  const { editor, path, rawMode, scopeRef } = options

  const update = useEffectEvent(() => {
    const scope = scopeRef.current
    const view = rawMode ? rawEditorView(scope) : null
    const focused = document.activeElement
    const ownsFocus = scope?.contains(focused) || (focused && focused === buttonRef.current)
    const selection = path && ownsFocus && (!rawMode || view)
      ? aiNoteEditorSelectionPoint(editor, view)
      : null
    const next = path && selection ? { path, ...selection } : null
    setPoint((previous) => previous?.path === next?.path
      && previous?.left === next?.left
      && previous?.top === next?.top ? previous : next)
  })

  useEffect(() => {
    if (!visible) return
    let frame = 0
    const scheduleUpdate = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }
    const events = ['selectionchange', 'focusin', 'scroll'] as const
    events.forEach((name) => document.addEventListener(name, scheduleUpdate, true))
    window.addEventListener('resize', scheduleUpdate)
    scheduleUpdate()
    return () => {
      cancelAnimationFrame(frame)
      events.forEach((name) => document.removeEventListener(name, scheduleUpdate, true))
      window.removeEventListener('resize', scheduleUpdate)
    }
  }, [path, rawMode, visible])

  return visible && point?.path === path ? point : null
}

export function EditorAiWritingTools(props: EditorAiWritingToolsProps) {
  const { children, scopeRef, editor, path, rawMode, target, vaultPath, vaultPaths, locale, flushContent, renameFilename, nameGeneratedNote } = props
  const readOnly = useSharedReadOnly(path)
  const canWrite = Boolean(path && target && vaultPath && !readOnly)
  const [session, setSession] = useState<WritingSession | null>(null)
  const rewriteButtonRef = useRef<HTMLButtonElement>(null)
  const activeSession = canWrite && session?.path === path && session.rawMode === rawMode ? session : null
  if (session && !activeSession) setSession(null)

  const open = useCallback((requestedMode: AiNoteWritingMode): boolean => {
    if (!canWrite || !path || !target || activeSession) return false
    const rawView = rawMode ? rawEditorView(scopeRef.current) : null
    const snapshot = rawMode
      ? rawView && captureRawAiNoteEditor(rawView)
      : captureRichAiNoteEditor(editor, vaultPath)
    if (!snapshot || (requestedMode === 'rewrite' && !snapshot.hasSelection)) return false
    const mode = requestedMode === 'insert' && snapshot.hasSelection ? 'rewrite' : requestedMode
    setSession({ path, rawMode, mode, target, snapshot })
    return true
  }, [activeSession, canWrite, editor, path, rawMode, scopeRef, target, vaultPath])

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (isQuickInsertShortcut(event, scopeRef.current) && open('insert')) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  })
  useEffect(() => {
    if (!canWrite) return
    const listener = (event: KeyboardEvent) => onShortcut(event)
    window.addEventListener('keydown', listener, true)
    return () => window.removeEventListener('keydown', listener, true)
  }, [canWrite])

  const includeTitle = activeSession?.mode === 'insert' && hasNoNoteBody(activeSession.snapshot.markdown)
  const apply = async (response: string, instruction: string): Promise<boolean> => {
    if (!activeSession?.snapshot.isCurrent()) return false
    if (activeSession.mode === 'rename') {
      if (!renameFilename) return false
      flushContent(activeSession.path)
      return await renameFilename(activeSession.path, response) !== false
    }

    const markdown = includeTitle ? titledAiNoteMarkdown(response, instruction) : response
    if (!activeSession.snapshot.apply(markdown)) return false
    if (includeTitle) {
      const title = extractH1TitleFromContent(markdown)
      if (title && nameGeneratedNote) {
        flushContent(activeSession.path)
        await nameGeneratedNote(activeSession.path, title)
      }
    }
    return true
  }

  const point = useSelectionPoint(props, canWrite && !activeSession, rewriteButtonRef)
  const rewriteLabel = translate(locale, 'editor.aiWriting.rewrite')
  const actions = useMemo(() => canWrite ? {
    quickInsert: () => open('insert'),
    smartRename: renameFilename ? () => open('rename') : undefined,
  } : null, [canWrite, open, renameFilename])

  return (
    <EditorAiWritingActions.Provider value={actions}>
      {children}
      {point && createPortal(
        <Button
          ref={rewriteButtonRef}
          type="button"
          size="icon-sm"
          variant="outline"
          className="fixed z-50 rounded-full shadow-sm"
          style={{ left: Math.max(4, Math.min(point.left, window.innerWidth - 36)), top: Math.max(4, Math.min(point.top + 4, window.innerHeight - 36)) }}
          aria-label={rewriteLabel}
          title={rewriteLabel}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => open('rewrite')}
        >
          <Sparkle size={16} />
        </Button>,
        document.body,
      )}
      {activeSession && vaultPath && (
        <AiNoteWritingDialog
          mode={activeSession.mode}
          sourceText={activeSession.mode === 'rewrite' ? activeSession.snapshot.selectedText : activeSession.snapshot.markdown}
          includeTitle={Boolean(includeTitle)}
          target={activeSession.target}
          vaultPath={vaultPath}
          vaultPaths={vaultPaths}
          locale={locale}
          onClose={() => setSession(null)}
          onApply={apply}
        />
      )}
    </EditorAiWritingActions.Provider>
  )
}
