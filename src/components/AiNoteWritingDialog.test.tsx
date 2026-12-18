import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { agentTargets } from '../lib/aiTargets'
import { generateAiNoteWriting } from '../utils/aiNoteWriting'
import { AiNoteWritingDialog } from './AiNoteWritingDialog'

vi.mock('../utils/aiNoteWriting', () => ({ generateAiNoteWriting: vi.fn() }))

const generate = vi.mocked(generateAiNoteWriting)
const target = agentTargets()[0]

function renderDialog(mode: 'insert' | 'rewrite' | 'rename', onApply = vi.fn().mockResolvedValue(true)) {
  const onClose = vi.fn()
  render(
    <AiNoteWritingDialog
      mode={mode}
      sourceText="First draft"
      includeTitle={false}
      target={target}
      vaultPath="/vault"
      locale="en"
      onClose={onClose}
      onApply={onApply}
    />,
  )
  return { onClose, onApply }
}

describe('AiNoteWritingDialog', () => {
  beforeEach(() => {
    generate.mockReset()
  })

  it.each(['insert', 'rewrite'] as const)('applies a generated %s from the prompt submission', async (mode) => {
    let finishGeneration!: (answer: string) => void
    generate.mockReturnValueOnce(new Promise((resolve) => { finishGeneration = resolve }))
    const { onApply, onClose } = renderDialog(mode)
    const instruction = screen.getByRole('textbox', { name: 'Instruction' })

    expect(instruction).toHaveFocus()
    expect(fireEvent.keyDown(instruction, { key: 'Enter' })).toBe(true)
    fireEvent.change(instruction, { target: { value: 'Shorten this\nKeep the meaning' } })
    expect(generate).toHaveBeenCalledTimes(0)
    fireEvent.keyDown(instruction, { key: 'Enter', ctrlKey: true })
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({
      mode, sourceText: 'First draft', instruction: 'Shorten this\nKeep the meaning',
    }))
    expect(onApply).not.toHaveBeenCalled()

    await act(async () => finishGeneration('Generated text'))
    expect(onApply).toHaveBeenCalledExactlyOnceWith('Generated text', 'Shorten this\nKeep the meaning')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('locks an automatic edit until writing completes', async () => {
    generate.mockResolvedValueOnce('Generated text')
    let finishWrite!: (applied: boolean) => void
    const write = new Promise<boolean>((resolve) => { finishWrite = resolve })
    const { onApply, onClose } = renderDialog('insert', vi.fn().mockReturnValue(write))
    const instruction = screen.getByRole('textbox', { name: 'Instruction' })
    fireEvent.change(instruction, { target: { value: 'Draft a summary' } })
    await act(async () => fireEvent.keyDown(instruction, { key: 'Enter', ctrlKey: true }))

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Send message' })).toHaveAttribute('aria-busy', 'true')
    fireEvent.keyDown(instruction, { key: 'Enter', ctrlKey: true })
    expect(generate).toHaveBeenCalledOnce()
    expect(onApply).toHaveBeenCalledOnce()
    expect(onClose).not.toHaveBeenCalled()

    await act(async () => finishWrite(true))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('keeps the prompt and reports when automatic application rejects a stale edit', async () => {
    generate.mockResolvedValueOnce('Generated text')
    const { onApply, onClose } = renderDialog('rewrite', vi.fn().mockResolvedValue(false))
    const instruction = screen.getByRole('textbox', { name: 'Instruction' })

    fireEvent.change(instruction, { target: { value: 'Make it clearer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't apply the response")
    expect(onApply).toHaveBeenCalledExactlyOnceWith('Generated text', 'Make it clearer')
    expect(instruction).toHaveValue('Make it clearer')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('allows an empty rename instruction and keeps the edited filename after an apply failure', async () => {
    generate.mockResolvedValueOnce('Suggested name')
    const { onApply, onClose } = renderDialog('rename', vi.fn().mockResolvedValue(false))

    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ mode: 'rename', instruction: '' }))
    const filename = await screen.findByRole('textbox', { name: 'Filename' })
    expect(filename).toHaveValue('Suggested name')
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.change(filename, { target: { value: 'My note name' } })
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }))

    expect(onApply).toHaveBeenCalledWith('My note name', '')
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't apply the response")
    expect(filename).toHaveValue('My note name')
    expect(onClose).toHaveBeenCalledTimes(0)
  })

  it('retains the instruction on generation failure and aborts a retry when closed', async () => {
    generate.mockRejectedValueOnce(new Error('Provider offline'))
    let finishRetry!: (answer: string) => void
    generate.mockReturnValueOnce(new Promise((resolve) => { finishRetry = resolve }))
    const { onApply, onClose } = renderDialog('insert')
    const instruction = screen.getByRole('textbox', { name: 'Instruction' })

    fireEvent.change(instruction, { target: { value: 'Draft a summary' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The AI request failed.')
    expect(instruction).toHaveValue('Draft a summary')
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    const signal = generate.mock.calls[1][0].signal
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await act(async () => finishRetry('Late answer'))

    expect(signal?.aborted).toBe(true)
    expect(screen.queryByText('Late answer')).toBeNull()
    expect(onApply).toHaveBeenCalledTimes(0)
    expect(onClose).toHaveBeenCalledOnce()
  })
})
