import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setPreferredAgentModel } from '../lib/aiAgentModelPreferences'
import { configuredModelTargets, DEFAULT_MODEL_CAPABILITIES } from '../lib/aiTargets'
import { type AiNoteWritingRequest, generateAiNoteWriting, titledAiNoteMarkdown } from './aiNoteWriting'
import { streamAiAgent } from './streamAiAgent'
import { streamAiModel } from './streamAiModel'

vi.mock('./streamAiAgent', () => ({ streamAiAgent: vi.fn() }))
vi.mock('./streamAiModel', () => ({ streamAiModel: vi.fn() }))

const agentStream = vi.mocked(streamAiAgent)
const modelStream = vi.mocked(streamAiModel)
const [modelTarget] = configuredModelTargets([{
  id: 'openai', name: 'OpenAI', kind: 'open_ai',
  models: [{ id: 'gpt-4.1', capabilities: { ...DEFAULT_MODEL_CAPABILITIES, tools: true } }],
}])
const request: AiNoteWritingRequest = {
  mode: 'insert',
  target: { kind: 'agent', agent: 'codex', id: 'agent:codex', label: 'Codex', shortLabel: 'Codex' },
  vaultPath: '/private/vault',
  vaultPaths: ['/private/vault', '/another/vault'],
  instruction: 'Draft a release plan',
}

beforeEach(() => {
  vi.resetAllMocks()
  agentStream.mockResolvedValue(undefined)
  modelStream.mockResolvedValue(undefined)
  setPreferredAgentModel('codex', null)
})

describe('titledAiNoteMarkdown', () => {
  it('keeps a generated H1 and unwraps only the outer Markdown fence', () => {
    const body = '# Veröffentlichung\n\n```js\nrun()\n```'
    expect(titledAiNoteMarkdown(`\`\`\`\`markdown\n${body}\n\`\`\`\``, 'Fallback')).toBe(body)
  })

  it('adds a deterministic title without changing a standalone fenced or indented code block', () => {
    const prompt = 'Draft a release plan'
    expect(titledAiNoteMarkdown('```js\nrun()\n```', prompt)).toBe('# Release plan\n\n```js\nrun()\n```')
    expect(titledAiNoteMarkdown('    # Sample code', prompt)).toBe('# Release plan\n\n    # Sample code')
  })

  it('uses the returned frontmatter title when there is no H1', () => {
    const frontmatter = '---\ntitle: Launch Notes\n---\n'
    expect(titledAiNoteMarkdown(`${frontmatter}\nRelease details`, 'Fallback')).toBe(
      `${frontmatter}# Launch Notes\n\nRelease details`,
    )
  })
})

describe('generateAiNoteWriting', () => {
  it('waits for agent completion and uses the preferred model in Safe mode', async () => {
    setPreferredAgentModel('codex', 'preferred-model')
    const generation = generateAiNoteWriting({ ...request, includeTitle: true })
    const completed = vi.fn()
    void generation.then(completed)

    const [stream] = agentStream.mock.calls[0]
    expect(stream).toMatchObject({
      agent: 'codex', model: 'preferred-model', permissionMode: 'safe',
      vaultPath: request.vaultPath, vaultPaths: request.vaultPaths,
    })
    expect(stream.systemPrompt).toContain('Do not use tools')
    expect(stream.systemPrompt).toContain('H1 title')
    await agentStream.mock.results[0].value
    expect(completed).not.toHaveBeenCalled()

    stream.callbacks.onText('# Release Plan\n\n')
    stream.callbacks.onText('Run smoke checks.')
    stream.callbacks.onDone()
    await expect(generation).resolves.toBe('# Release Plan\n\nRun smoke checks.')
  })

  it('sends the prior answer and source text to the direct model without vault paths', async () => {
    const instruction = 'Make it shorter'
    const sourceText = '**Original text**'
    const previousAnswer = 'Prior draft with notes'
    const generation = generateAiNoteWriting({
      ...request, mode: 'rewrite', target: modelTarget, instruction, sourceText, previousAnswer,
    })
    const [stream] = modelStream.mock.calls[0]
    expect(stream).toMatchObject({ provider: modelTarget.provider, model: modelTarget.model })
    expect(stream).not.toHaveProperty('vaultPath')
    expect(stream).not.toHaveProperty('vaultPaths')
    expect(stream.systemPrompt).not.toContain('H1 title')
    expect(stream.systemPrompt).toContain('Revise the previous answer')
    expect(JSON.parse(stream.message)).toEqual({ instruction, sourceText, previousAnswer })
    await modelStream.mock.results[0].value

    stream.callbacks.onText('```md\n**Short draft**\n```')
    stream.callbacks.onDone()
    await expect(generation).resolves.toBe('**Short draft**')
  })

  it('normalizes LaTeX delimiters in generated notes and preserves examples in code', async () => {
    const generation = generateAiNoteWriting(request)
    const [stream] = agentStream.mock.calls[0]
    const codeExample = String.raw`\(x^2\)`
    const fencedCode = ['````markdown', '```', String.raw`\[`, 'x^2', String.raw`\]`, '```', '````']
    stream.callbacks.onText([
      `Inline ${String.raw`\( \sqrt{x} \)`} and $y^2$.`,
      String.raw`\[`,
      String.raw`\frac{1}{2}`,
      String.raw`\]`,
      `Example: \`${codeExample}\``,
      '',
      ...fencedCode,
      '',
      String.raw`\[z^2\]`,
      '',
      String.raw`Unclosed delimiters: \(x^2 and \[y^2.`,
    ].join('\n'))
    stream.callbacks.onDone()

    await expect(generation).resolves.toBe([
      String.raw`Inline $\sqrt{x}$ and $y^2$.`,
      '',
      '$$', String.raw`\frac{1}{2}`, '$$',
      '',
      `Example: \`${codeExample}\``,
      '',
      ...fencedCode,
      '',
      '$$', 'z^2', '$$',
      '',
      String.raw`Unclosed delimiters: \(x^2 and \[y^2.`,
    ].join('\n'))
  })

  it('normalizes a generated filename while keeping Unicode and case', async () => {
    const generation = generateAiNoteWriting({ ...request, mode: 'rename', instruction: '' })
    const { callbacks } = agentStream.mock.calls[0][0]
    callbacks.onText('# “München API 計画.MD”\n')
    callbacks.onDone()
    await expect(generation).resolves.toBe('München API 計画')
  })

  it.each(['../Secret', 'Title\nA rationale', 'Title: draft', 'CON.md', '```\nTitle\n```'])(
    'rejects an invalid generated filename %j', async (answer) => {
      const generation = generateAiNoteWriting({ ...request, mode: 'rename' })
      const { callbacks } = agentStream.mock.calls[0][0]
      callbacks.onText(answer)
      callbacks.onDone()
      await expect(generation).rejects.toThrow('invalid note title')
    },
  )

  it('rejects a stream error despite receiving partial text and Done', async () => {
    const generation = generateAiNoteWriting(request)
    const { callbacks } = agentStream.mock.calls[0][0]
    callbacks.onText('Partial result')
    callbacks.onError('Provider disconnected')
    callbacks.onDone()
    await expect(generation).rejects.toThrow('Provider disconnected')
  })

  it('aborts the agent stream and rejects when the agent starts a tool', async () => {
    const generation = generateAiNoteWriting(request)
    const { callbacks, signal } = agentStream.mock.calls[0][0]
    signal?.addEventListener('abort', callbacks.onDone)
    callbacks.onToolStart('get_note', 'tool-1')
    expect(signal?.aborted).toBe(true)
    await expect(generation).rejects.toThrow('attempted to use a tool')
  })

  it('rejects a transport rejection or an empty response', async () => {
    agentStream.mockRejectedValueOnce(new Error('Transport failed'))
    await expect(generateAiNoteWriting(request)).rejects.toThrow('Transport failed')

    const generation = generateAiNoteWriting(request)
    const { callbacks } = agentStream.mock.calls[1][0]
    callbacks.onText('```markdown\n\n```')
    callbacks.onDone()
    await expect(generation).rejects.toThrow('empty response')
  })

  it('rejects on abort without waiting for callbacks and skips pre-aborted requests', async () => {
    const controller = new AbortController()
    const generation = generateAiNoteWriting({ ...request, target: modelTarget, signal: controller.signal })
    const { callbacks, signal } = modelStream.mock.calls[0][0]
    expect(signal?.aborted).toBe(false)
    controller.abort()
    expect(signal?.reason).toBe(controller.signal.reason)
    await expect(generation).rejects.toMatchObject({ name: 'AbortError' })
    callbacks.onText('Late response')
    callbacks.onDone()

    await expect(generateAiNoteWriting({ ...request, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(agentStream).not.toHaveBeenCalled()
  })
})
