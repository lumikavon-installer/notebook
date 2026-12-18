import { ArrowsClockwise } from '@phosphor-icons/react'
import { useAppLocale } from '../hooks/useAppPreferences'
import { translate } from '../lib/i18n'

export interface DetectedRename {
  old_path: string
  new_path: string
}

interface RenameDetectedBannerProps {
  renames: DetectedRename[]
  onUpdate: () => void
  onDismiss: () => void
}

export function RenameDetectedBanner({ renames, onUpdate, onDismiss }: RenameDetectedBannerProps) {
  const locale = useAppLocale()
  if (renames.length === 0) return null

  const count = renames.length
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-border bg-muted px-4 py-2 text-[13px]">
      <ArrowsClockwise size={16} className="shrink-0 text-accent-foreground" />
      <span className="flex-1 text-foreground">
        {translate(locale, 'renameDetected.message', { count })}
      </span>
      <button type="button"
        className="shrink-0 cursor-pointer rounded-md bg-primary px-3 py-1 text-[12px] font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
        onClick={onUpdate}
      >
        Update wikilinks
      </button>
      <button type="button"
        className="shrink-0 cursor-pointer rounded-md border border-border bg-transparent px-3 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted"
        onClick={onDismiss}
      >
        Ignore
      </button>
    </div>
  )
}
