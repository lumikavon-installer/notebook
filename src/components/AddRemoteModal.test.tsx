import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AddRemoteModal } from './AddRemoteModal'
import { AppPreferencesProvider } from '../hooks/useAppPreferences'

vi.mock('../mock-tauri', () => ({
  isTauri: () => false,
  mockInvoke: vi.fn(),
}))

import { mockInvoke } from '../mock-tauri'

const mockInvokeFn = vi.mocked(mockInvoke)

describe('AddRemoteModal', () => {
  const onClose = vi.fn()
  const onRemoteConnected = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockInvokeFn.mockResolvedValue({
      status: 'connected',
      message: 'Remote connected. This vault now tracks origin/main.',
    })
  })

  it('renders the add-remote form when open', async () => {
    render(
      <AddRemoteModal
        open={true}
        vaultPath="/vault"
        onClose={onClose}
        onRemoteConnected={onRemoteConnected}
      />
    )

    expect(screen.getByText('Add Remote')).toBeInTheDocument()
    const input = screen.getByTestId('add-remote-url')
    await waitFor(() => expect(input).toHaveFocus())
  })

  it('submits the repository URL to git_add_remote', async () => {
    render(
      <AddRemoteModal
        open={true}
        vaultPath="/vault"
        onClose={onClose}
        onRemoteConnected={onRemoteConnected}
      />
    )

    fireEvent.change(screen.getByTestId('add-remote-url'), {
      target: { value: 'git@github.com:user/my-vault.git' },
    })
    fireEvent.click(screen.getByTestId('add-remote-submit'))

    await waitFor(() => {
      expect(mockInvokeFn).toHaveBeenCalledWith('git_add_remote', {
        request: {
          vaultPath: '/vault',
          remoteUrl: 'git@github.com:user/my-vault.git',
        },
      })
    })

    expect(onRemoteConnected).toHaveBeenCalledWith('Remote connected. This vault now tracks origin/main.')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('updates its notebook explanation when the interface language changes', () => {
    const modal = <AddRemoteModal open={true} vaultPath="/vault" onClose={onClose} onRemoteConnected={onRemoteConnected} />
    const { rerender } = render(<AppPreferencesProvider appLocale="en">{modal}</AppPreferencesProvider>)
    expect(screen.getByRole('dialog')).toHaveTextContent('notebook will only connect the vault')

    rerender(<AppPreferencesProvider appLocale="zh-CN">{modal}</AppPreferencesProvider>)
    expect(screen.getByRole('dialog')).toHaveTextContent('notebook 仅在远程历史可安全使用时连接笔记库。')
  })

  it('shows backend validation errors without closing the modal', async () => {
    mockInvokeFn.mockResolvedValueOnce({
      status: 'incompatible_history',
      message: 'This repository has unrelated history.',
    })

    render(
      <AddRemoteModal
        open={true}
        vaultPath="/vault"
        onClose={onClose}
        onRemoteConnected={onRemoteConnected}
      />
    )

    fireEvent.change(screen.getByTestId('add-remote-url'), {
      target: { value: 'https://example.com/repo.git' },
    })
    fireEvent.click(screen.getByTestId('add-remote-submit'))

    await waitFor(() => {
      expect(screen.getByTestId('add-remote-error')).toHaveTextContent('This repository has unrelated history.')
    })

    expect(onRemoteConnected).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })
})
