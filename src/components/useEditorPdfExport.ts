import { useCallback, useEffect, useState, type MutableRefObject } from 'react'
import { translate, type AppLocale } from '../lib/i18n'
import { notePdfExportFilename, printActiveNoteAsPdf } from '../utils/notePdfExport'
import type { VaultEntry } from '../types'
import { isMarkdownEntry } from '../utils/typeDefinitions'
import { isHtmlFileEntry } from '../utils/filePreview'
import { errorMessage } from '../utils/vaultErrors'

interface EditorPdfExportTab {
  entry: VaultEntry
}

interface UseEditorPdfExportParams {
  activeTab: EditorPdfExportTab | null
  diffMode: boolean
  handleToggleDiffExclusive: () => void | Promise<void>
  handleToggleRawExclusive: () => void
  locale?: AppLocale
  onToast?: (message: string | null) => void
  pdfExportRef?: MutableRefObject<(() => void) | null>
  rawMode: boolean
}

interface PreparePdfExportModeParams {
  diffMode: boolean
  handleToggleDiffExclusive: () => void | Promise<void>
  handleToggleRawExclusive: () => void
  rawMode: boolean
  setPendingExport: (pending: boolean) => void
}

interface PdfExportErrorParams {
  error: unknown
  locale: AppLocale
  onToast?: (message: string | null) => void
}

interface PendingPdfExportParams {
  activeTab: EditorPdfExportTab | null
  diffMode: boolean
  locale: AppLocale
  onToast?: (message: string | null) => void
  pendingExport: boolean
  rawMode: boolean
  setPendingExport: (pending: boolean) => void
}

function isPdfExportableTab(activeTab: EditorPdfExportTab | null): activeTab is EditorPdfExportTab {
  return Boolean(activeTab && (isMarkdownEntry(activeTab.entry) || isHtmlFileEntry(activeTab.entry)))
}

function reportPdfExportError({ error, locale, onToast }: PdfExportErrorParams): void {
  onToast?.(
    translate(locale, 'editor.exportPdf.failed', {
      error: errorMessage(error),
    }),
  )
}

async function preparePdfExportMode({
  diffMode,
  handleToggleDiffExclusive,
  handleToggleRawExclusive,
  rawMode,
  setPendingExport,
}: PreparePdfExportModeParams): Promise<void> {
  if (diffMode) await Promise.resolve(handleToggleDiffExclusive())
  if (rawMode) handleToggleRawExclusive()
  setPendingExport(true)
}

function usePendingPdfExport({
  activeTab,
  diffMode,
  locale,
  onToast,
  pendingExport,
  rawMode,
  setPendingExport,
}: PendingPdfExportParams): void {
  useEffect(() => {
    if (!pendingExport || diffMode || rawMode || !isPdfExportableTab(activeTab)) return

    let cancelled = false
    const defaultFilename = notePdfExportFilename(activeTab.entry.filename)

    void printActiveNoteAsPdf({ defaultFilename })
      .catch((error: unknown) => {
        if (!cancelled) reportPdfExportError({ error, locale, onToast })
      })
      .finally(() => {
        if (!cancelled) setPendingExport(false)
      })

    return () => {
      cancelled = true
    }
  }, [activeTab, diffMode, locale, onToast, pendingExport, rawMode, setPendingExport])
}

function useRegisteredPdfExportHandler(
  pdfExportRef: MutableRefObject<(() => void) | null> | undefined,
  exportNoteAsPdf: () => void,
): void {
  useEffect(() => {
    if (!pdfExportRef) return undefined

    pdfExportRef.current = exportNoteAsPdf
    return () => {
      if (pdfExportRef.current === exportNoteAsPdf) {
        pdfExportRef.current = null
      }
    }
  }, [exportNoteAsPdf, pdfExportRef])
}

export function useEditorPdfExport(options: UseEditorPdfExportParams): () => void {
  const {
    activeTab,
    diffMode,
    handleToggleDiffExclusive,
    handleToggleRawExclusive,
    locale = 'en',
    onToast,
    pdfExportRef,
    rawMode,
  } = options
  const [pendingExport, setPendingExport] = useState(false)

  const exportNoteAsPdf = useCallback(
    () => {
      if (!isPdfExportableTab(activeTab)) {
        onToast?.(translate(locale, 'editor.exportPdf.unavailable'))
        return
      }

      void preparePdfExportMode({
        diffMode,
        handleToggleDiffExclusive,
        handleToggleRawExclusive,
        rawMode,
        setPendingExport,
      }).catch((error: unknown) => {
        reportPdfExportError({ error, locale, onToast })
      })
    },
    [activeTab, diffMode, handleToggleDiffExclusive, handleToggleRawExclusive, locale, onToast, rawMode],
  )

  usePendingPdfExport({
    activeTab,
    diffMode,
    locale,
    onToast,
    pendingExport,
    rawMode,
    setPendingExport,
  })
  useRegisteredPdfExportHandler(pdfExportRef, exportNoteAsPdf)

  return exportNoteAsPdf
}
