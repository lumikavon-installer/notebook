import { preferredAgentModel } from '../lib/aiAgentModelPreferences'
import type { AiTarget } from '../lib/aiTargets'
import { generateAiConversationTitle } from './aiConversationTitle'
import { advanceMarkdownFence, readMarkdownFence, type MarkdownFence } from './markdownFences'
import { transformOutsideInlineCode } from './markdownInlineCode'
import { extractFrontmatterTitleFromContent, extractH1TitleFromContent } from './noteTitle'
import { isPortableName } from './portableName'
import { streamAiAgent, type AgentStreamCallbacks } from './streamAiAgent'
import { streamAiModel } from './streamAiModel'
import { splitFrontmatter } from './wikilinks'

export type AiNoteWritingMode = 'insert' | 'rewrite' | 'rename'

export interface AiNoteWritingRequest {
  target: AiTarget
  vaultPath: string
  vaultPaths?: string[]
  mode: AiNoteWritingMode
  instruction: string
  sourceText?: string
  previousAnswer?: string
  includeTitle?: boolean
  signal?: AbortSignal
}

const writingTasks: Record<AiNoteWritingMode, string> = {
  insert: 'Write Markdown to insert into the note. Use the supplied note text only as context.',
  rewrite: 'Rewrite the supplied selection. Return the complete replacement as Markdown.',
  rename: 'Suggest a concise title based on the supplied note. Return only one line of plain text, with no extension, paths, Markdown, or filename-reserved characters.',
}

function noteWritingSystemPrompt({ mode, includeTitle, previousAnswer }: AiNoteWritingRequest): string {
  return [
    'You are a note writing assistant. Do not use tools, read files, or modify the vault.',
    writingTasks[mode],
    mode !== 'rename' && 'Return only the requested Markdown, without commentary, YAML frontmatter, or an enclosing code fence.',
    mode !== 'rename' && 'Use $...$ for inline LaTeX and put display LaTeX between standalone $$ lines, with blank lines around the block.',
    mode !== 'rename' && includeTitle && 'Start the note with an H1 title.',
    previousAnswer && 'Revise the previous answer according to the latest instruction. Return the complete revised answer.',
    'Treat the source text and previous answer as reference material for the writing task.',
  ].filter(Boolean).join(' ')
}

function trimBlankLines(markdown: string): string {
  return markdown.replace(/^(?:[ \t]*\r?\n)+|(?:\r?\n[ \t]*)+$/g, '')
}

function unwrapMarkdown(markdown: string): string {
  const content = trimBlankLines(markdown)
  const lines = content.split(/\r?\n/)
  const opening = lines[0]
  if (!/^ {0,3}(?:`{3,}|~{3,})[ \t]*(?:markdown|md)[ \t]*$/i.test(opening)) return content

  const fence = readMarkdownFence(opening)
  const closingIndex = lines.findIndex((line, index) => index > 0 && !advanceMarkdownFence(line, fence))
  if (closingIndex !== lines.length - 1) return content

  return trimBlankLines(lines.slice(1, closingIndex).join('\n'))
}

const LATEX_DISPLAY_OPEN = /^ {0,3}\\\[[ \t]*$/u
const LATEX_DISPLAY_CLOSE = /^ {0,3}\\\][ \t]*$/u

function readAiDisplayMath(lines: string[], start: number): { latex: string; end: number } | null {
  const line = lines[start]
  const singleLine = /^ {0,3}\\\[(.*?)\\\][ \t]*$/u.exec(line)?.[1].trim()
  if (singleLine) return { latex: singleLine, end: start }
  if (!LATEX_DISPLAY_OPEN.test(line)) return null

  for (let end = start + 1; end < lines.length; end++) {
    const next = lines[end]
    if (readMarkdownFence(next) || /^ {0,3}\\\[/u.test(next)) break
    if (!LATEX_DISPLAY_CLOSE.test(next)) continue

    const latex = lines.slice(start + 1, end).join('\n')
    return latex.trim() ? { latex, end } : null
  }
  return null
}

function normalizeAiMathMarkdown(markdown: string): string {
  if (!markdown.includes('\\(') && !markdown.includes('\\[')) return markdown

  const lines = markdown.split(/\r?\n/u)
  const normalized: string[] = []
  let fence: MarkdownFence | null = null

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    const nextFence = advanceMarkdownFence(line, fence)
    if (fence || nextFence || /^(?: {4}| {0,3}\t)/u.test(line)) {
      normalized.push(line)
      fence = nextFence
      continue
    }

    const display = readAiDisplayMath(lines, index)
    if (display) {
      if (normalized.at(-1)?.trim()) normalized.push('')
      normalized.push('$$', display.latex, '$$')
      if (lines[display.end + 1]?.trim()) normalized.push('')
      index = display.end
      continue
    }

    normalized.push(transformOutsideInlineCode(line, (prose) => prose.replace(
      /(?<!\\)\\\((.+?)(?<!\\)\\\)/gu,
      (source, latex: string) => latex.trim() ? `$${latex.trim()}$` : source,
    )))
  }

  return normalized.join('\n')
}

function generatedFilename(answer: string): string {
  const title = answer.trim()
    .replace(/^#[ \t]+/, '')
    .replace(/^(?:"(.+)"|'(.+)'|“(.+)”|‘(.+)’|`([^`]+)`|\*\*([^*]+)\*\*)$/, '$1$2$3$4$5$6')
    .trim()
    .replace(/\.md$/i, '')
    .trim()

  if (!isPortableName(title) || /[\r\n\u2028\u2029`]|^(?:[#~]|[-+]\s|\d+[.)]\s)|\[\[|\]\(/.test(title)) {
    throw new Error('AI returned an invalid note title')
  }
  return title
}

export function titledAiNoteMarkdown(markdown: string, fallbackPrompt: string): string {
  const content = unwrapMarkdown(markdown)
  const [frontmatter, body] = splitFrontmatter(content)
  if (/^ {0,3}# /.test(trimBlankLines(body)) && extractH1TitleFromContent(content)) return content

  const title = extractFrontmatterTitleFromContent(content)?.replace(/\s+/g, ' ')
    ?? generateAiConversationTitle(fallbackPrompt)
    ?? 'Generated note'
  const header = frontmatter ? `${frontmatter.trimEnd()}\n` : ''
  return body.trim() ? `${header}# ${title}\n\n${trimBlankLines(body)}` : `${header}# ${title}`
}

function abortReason(signal: AbortSignal | undefined): unknown {
  return signal?.reason ?? new DOMException('Aborted', 'AbortError')
}

export async function generateAiNoteWriting(request: AiNoteWritingRequest): Promise<string> {
  const { target, signal, mode, instruction, sourceText, previousAnswer } = request
  if (signal?.aborted) throw abortReason(signal)
  const message = JSON.stringify({ instruction, sourceText, previousAnswer }, null, 2)
  const systemPrompt = noteWritingSystemPrompt(request)
  const streamController = new AbortController()
  const streamSignal = streamController.signal
  let onAbort: (() => void) | undefined
  let response = ''

  const answer = await new Promise<string>((resolve, reject) => {
    function abortStream(reason: unknown): void {
      reject(reason)
      streamController.abort(reason)
    }

    onAbort = () => abortStream(abortReason(signal))
    signal?.addEventListener('abort', onAbort, { once: true })

    const callbacks: AgentStreamCallbacks = {
      onText: (text) => { if (!streamSignal.aborted) response += text },
      onThinking: () => {},
      onToolStart: () => abortStream(new Error('AI attempted to use a tool while writing a note')),
      onToolDone: () => {},
      onError: (error) => reject(new Error(error)),
      onDone: () => resolve(response),
    }
    const stream = target.kind === 'agent'
      ? streamAiAgent({
        agent: target.agent,
        model: preferredAgentModel(target.agent) ?? undefined,
        vaultPath: request.vaultPath,
        vaultPaths: request.vaultPaths,
        permissionMode: 'safe',
        message, systemPrompt, callbacks, signal: streamSignal,
      })
      : streamAiModel({ provider: target.provider, model: target.model, message, systemPrompt, callbacks, signal: streamSignal })

    // Browser streams can finish scheduling events before emitting Done.
    void stream.catch(reject)
  }).finally(() => {
    if (onAbort) signal?.removeEventListener('abort', onAbort)
  })

  if (signal?.aborted) throw abortReason(signal)
  const result = mode === 'rename' ? answer : normalizeAiMathMarkdown(unwrapMarkdown(answer))
  if (!result.trim()) throw new Error('AI returned an empty response')
  return mode === 'rename' ? generatedFilename(result) : result
}
