import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { AiTarget } from '../lib/aiTargets'
import { type AppLocale, type TranslationKey, translate } from '../lib/i18n'
import { type AiNoteWritingMode, generateAiNoteWriting } from '../utils/aiNoteWriting'

interface AiNoteWritingDialogProps {
  mode: AiNoteWritingMode
  sourceText: string
  includeTitle: boolean
  target: AiTarget
  vaultPath: string
  vaultPaths?: string[]
  locale: AppLocale
  onClose: () => void
  onApply: (response: string, instruction: string) => boolean | Promise<boolean>
}

type PendingAction = 'generate' | 'apply'

export function AiNoteWritingDialog({
  mode, sourceText, includeTitle, target, vaultPath, vaultPaths, locale, onClose, onApply,
}: AiNoteWritingDialogProps) {
  const [instruction, setInstruction] = useState('')
  const [renameSuggestion, setRenameSuggestion] = useState<{ text: string; instruction: string } | null>(null)
  const [filename, setFilename] = useState('')
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)
  const [error, setError] = useState<TranslationKey | null>(null)
  const pendingRequest = useRef<AbortController | null>(null)
  const instructionRef = useRef<HTMLTextAreaElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const instructionId = useId()
  const filenameId = useId()
  const isRename = mode === 'rename'
  const instructionOptional = isRename && !renameSuggestion
  const canGenerate = !pendingAction && (instructionOptional || !!instruction.trim())
  const filenameStem = filename.trim()

  useEffect(() => () => pendingRequest.current?.abort(), [])

  function close() {
    pendingRequest.current?.abort()
    onClose()
  }

  async function run(action: PendingAction, perform: (signal: AbortSignal) => Promise<TranslationKey | void>) {
    if (pendingRequest.current) return
    const request = new AbortController()
    pendingRequest.current = request
    setPendingAction(action)
    setError(null)
    const failureKey = action === 'generate' ? 'ai.accountModel.error.failed' : 'editor.aiWriting.applyFailed'

    try {
      const errorKey = await perform(request.signal)
      if (errorKey && !request.signal.aborted) setError(errorKey)
    } catch {
      if (!request.signal.aborted) setError(failureKey)
    } finally {
      if (!request.signal.aborted) {
        pendingRequest.current = null
        setPendingAction(null)
      }
    }
  }

  async function applyResponse(response: string, submittedInstruction: string, signal: AbortSignal): Promise<TranslationKey | void> {
    setPendingAction('apply')
    try {
      if (!await onApply(response, submittedInstruction)) return 'editor.aiWriting.applyFailed'
      if (!signal.aborted) close()
    } catch {
      return 'editor.aiWriting.applyFailed'
    }
  }

  function submit() {
    if (!canGenerate) return

    void run('generate', async (signal) => {
      const submittedInstruction = instruction.trim()
      const result = await generateAiNoteWriting({
        mode, instruction: submittedInstruction, sourceText, includeTitle, target, vaultPath, vaultPaths,
        previousAnswer: isRename ? renameSuggestion?.text : undefined,
        signal,
      })
      if (signal.aborted) return
      if (!result.trim()) return 'ai.accountModel.error.failed'
      if (!isRename) return applyResponse(result, submittedInstruction, signal)

      setRenameSuggestion({ text: result, instruction: submittedInstruction })
      setFilename(result)
      setInstruction((value) => value === instruction ? '' : value)
    })
  }

  function confirmRename() {
    if (!isRename || !renameSuggestion || !filenameStem) return
    void run('apply', (signal) => applyResponse(filenameStem, renameSuggestion.instruction, signal))
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && pendingAction !== 'apply') close() }}>
      <DialogContent
        aria-modal="true"
        aria-describedby={undefined}
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          const focused = document.activeElement
          if (focused instanceof HTMLElement) previousFocus.current = focused
          instructionRef.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (document.activeElement === document.body && previousFocus.current?.isConnected) {
            previousFocus.current.focus({ preventScroll: true })
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{translate(locale, `editor.aiWriting.${mode}`)}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          {renameSuggestion && isRename && (
            <div className="space-y-1.5">
              <label htmlFor={filenameId} className="text-sm font-medium">
                {translate(locale, 'noteList.rename.nameLabel')}
              </label>
              <Input
                id={filenameId}
                value={filename}
                disabled={pendingAction !== null}
                onChange={(event) => {
                  setFilename(event.target.value)
                  setError(null)
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                  event.preventDefault()
                  confirmRename()
                }}
              />
            </div>
          )}
          <div className="space-y-1.5">
            <label htmlFor={instructionId} className="text-sm font-medium">
              {translate(locale, instructionOptional ? 'editor.aiWriting.optionalInstruction' : 'editor.aiWriting.instruction')}
            </label>
            <Textarea
              id={instructionId}
              ref={instructionRef}
              value={instruction}
              placeholder={translate(locale, 'ai.panel.placeholder.ready', { agent: target.label })}
              onChange={(event) => setInstruction(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.nativeEvent.isComposing) return
                event.preventDefault()
                submit()
              }}
            />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{translate(locale, error)}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close} disabled={pendingAction === 'apply'}>
              {translate(locale, 'common.cancel')}
            </Button>
            <Button
              type="submit"
              variant={renameSuggestion ? 'outline' : 'default'}
              disabled={!canGenerate}
              aria-keyshortcuts="Control+Enter Meta+Enter"
              aria-busy={pendingAction === 'generate' || (!isRename && pendingAction === 'apply')}
            >
              {translate(locale, pendingAction === 'generate'
                ? 'git.commitMessage.generating'
                : instructionOptional ? 'git.commitMessage.generate' : 'ai.panel.send')}
            </Button>
            {renameSuggestion && isRename && (
              <Button type="button" disabled={!filenameStem || pendingAction !== null} onClick={confirmRename} aria-busy={pendingAction === 'apply'}>
                {translate(locale, 'noteList.rename.confirm')}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
