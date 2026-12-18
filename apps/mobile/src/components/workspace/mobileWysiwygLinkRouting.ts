import { parseMobileIncomingDeepLink } from '../../workspace/mobileDeepLinks'
import { mobileWikilinkHref } from '../../workspace/mobileWikilinks'

export const mobileWysiwygLinkActionType = 'mobile-open-link'

type MobileWysiwygLinkHandlers = {
  onNavigateWikilink?: (target: string) => void
  onOpenLink?: (href: string) => void
}

export function routeMobileWysiwygLink(
  href: string,
  handlers: MobileWysiwygLinkHandlers,
) {
  const wikilinkPrefix = mobileWikilinkHref('')
  if (href.startsWith(wikilinkPrefix)) {
    const target = decodeWikilinkTarget(href.slice(wikilinkPrefix.length))
    if (target) handlers.onNavigateWikilink?.(target)
    return
  }

  if (parseMobileIncomingDeepLink(href).kind === 'note' && handlers.onOpenLink) {
    handlers.onOpenLink(href)
    return
  }

  if (isSupportedExternalHref(href)) handlers.onOpenLink?.(href)
}

function decodeWikilinkTarget(encodedTarget: string): string | null {
  try {
    const target = decodeURIComponent(encodedTarget).trim()
    return target.length > 0 ? target : null
  } catch {
    return null
  }
}

function isSupportedExternalHref(href: string): boolean {
  try {
    const protocol = new URL(href).protocol.toLowerCase()
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(protocol)
  } catch {
    return false
  }
}
