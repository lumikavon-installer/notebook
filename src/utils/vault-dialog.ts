/**
 * Vault dialog utilities.
 * In Tauri mode, uses the native dialog plugin for folder picking.
 * In browser mode, falls back to window.prompt() for testing.
 */

import { isTauri } from '../mock-tauri'
import { errorMessage, errorMessageIncludes } from './vaultErrors'

const NS_OPEN_PANEL_UNAVAILABLE_MARKER = 'unexpected NULL returned from +[NSOpenPanel openPanel]'
const NATIVE_FOLDER_PICKER_RESTART_MESSAGE = 'Restart notebook before opening another folder picker on macOS.'

export class NativeFolderPickerBlockedError extends Error {
  constructor(message = NATIVE_FOLDER_PICKER_RESTART_MESSAGE) {
    super(message)
    this.name = 'NativeFolderPickerBlockedError'
  }
}

export function isNativeFolderPickerBlockedError(
  error: unknown,
): error is NativeFolderPickerBlockedError {
  return error instanceof NativeFolderPickerBlockedError
}

function isUnavailableNativeFolderPicker(error: unknown): boolean {
  return errorMessageIncludes(error, NS_OPEN_PANEL_UNAVAILABLE_MARKER)
}

export function formatFolderPickerActionError(
  action: string,
  error: unknown,
): string {
  if (isNativeFolderPickerBlockedError(error)) {
    return error.message
  }

  const message = errorMessage(error, '')

  return message ? `${action}: ${message}` : action
}

function normalizePickedFolderPath(selected: string | string[] | null): string | null {
  const selectedPath = Array.isArray(selected)
    ? (typeof selected[0] === 'string' ? selected[0] : null)
    : selected

  if (typeof selectedPath !== 'string') {
    return null
  }

  if (!selectedPath.startsWith('file://')) {
    return selectedPath
  }

  try {
    const parsed = new URL(selectedPath)
    if (parsed.protocol !== 'file:') {
      return selectedPath
    }

    const decodedPath = decodeURIComponent(parsed.pathname)
    if (parsed.hostname) {
      return `//${parsed.hostname}${decodedPath}`
    }

    if (/^\/[A-Za-z]:/.test(decodedPath)) {
      return decodedPath.slice(1)
    }

    return decodedPath
  } catch {
    return selectedPath
  }
}

let folderPickerRequestInFlight = false
let nativeFolderPickerBlocked = false

async function pickNativeFolder(title?: string): Promise<string | null> {
  if (nativeFolderPickerBlocked) {
    throw new NativeFolderPickerBlockedError()
  }

  try {
    const { open } = await import('@tauri-apps/plugin-dialog')
    const selected = await open({
      directory: true,
      multiple: false,
      title: title ?? 'Select folder',
    })
    return normalizePickedFolderPath(selected)
  } catch (error) {
    if (isUnavailableNativeFolderPicker(error)) {
      nativeFolderPickerBlocked = true
      throw new NativeFolderPickerBlockedError()
    }
    throw error
  }
}

/**
 * Opens a native folder picker dialog (Tauri) or falls back to prompt (browser).
 * Returns the selected folder path, or null if the user cancelled.
 */
export const pickFolder = async (title?: string): Promise<string | null> => {
  if (folderPickerRequestInFlight) return null

  folderPickerRequestInFlight = true
  try {
    if (isTauri()) {
      return await pickNativeFolder(title)
    }
    return normalizePickedFolderPath(prompt(title ?? 'Enter folder path:'))
  } finally {
    folderPickerRequestInFlight = false
  }
}
