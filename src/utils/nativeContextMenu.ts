export function installNativeContextMenuSuppression(document: Document): () => void {
  const preventOutsideWhiteboard = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('.tldraw-whiteboard')) return
    event.preventDefault()
  }
  const preventRemainingNativeMenu = (event: MouseEvent) => event.preventDefault()
  document.addEventListener('contextmenu', preventOutsideWhiteboard, true)
  document.addEventListener('contextmenu', preventRemainingNativeMenu)
  return () => {
    document.removeEventListener('contextmenu', preventOutsideWhiteboard, true)
    document.removeEventListener('contextmenu', preventRemainingNativeMenu)
  }
}
