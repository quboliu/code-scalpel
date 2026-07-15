/* draw-agent SSE client (v1→v2 fusion). Streams POST /api/cs/draw-agent/chat and dispatches
   the backend's event protocol to callbacks. The /api/cs proxy now passes text/event-stream
   straight through, so source.delta arrives incrementally and the canvas can render live. */

import {
  fetchCsResponse,
  type ParadigmReference,
  type ResolvedParadigmReference,
} from '@/lib/api'
import { readSseStream } from './sse'
import type { StudioNode } from './store'

export type DrawAgentRef = { kind: string; id: string; label?: string }
export type DrawAgentImage = { mime_type: string; data_base64: string }
export type DrawAgentAnnotation = {
  kind: 'marquee' | 'pen' | 'point'
  region?: { x: number; y: number; w: number; h: number }
  comment?: string
  selected_text?: string
  targets?: { cell_id: string; cell_kind: string; confidence: number }[]
}

export type DrawAgentRequest = {
  engine: string
  source: string
  message: string
  images?: DrawAgentImage[]
  annotations?: DrawAgentAnnotation[]
  conversation_id?: string
  diagram_set_id?: string
  paradigm_version_id?: string
  references?: DrawAgentRef[]
  paradigm_references?: ParadigmReference[]
  command?: { skill_slug?: string; builtin?: string }
}

export type DrawAgentError = { code?: string; reason?: string; hint?: string; message?: string; snippet?: string }

export type DrawAgentEvents = {
  onChatDelta?: (text: string) => void
  onSourceDelta?: (chunk: string) => void
  onSourceFinal?: (source: string) => void
  onThought?: (text: string) => void
  onToolUse?: (t: { id?: string; name?: string; args?: unknown }) => void
  onToolResult?: (t: { id?: string; summary?: string }) => void
  onReferencesResolved?: (references: ResolvedParadigmReference[]) => void
  onError?: (e: DrawAgentError) => void
}

export function diagramSetIdForDrawAgent(node: StudioNode | null): string | undefined {
  if (node?.kind !== 'diagram') return undefined
  return node.refId || undefined
}

function dispatch(event: string, data: unknown, ev: DrawAgentEvents) {
  const d: Record<string, unknown> | null =
    data != null && typeof data === 'object' ? (data as Record<string, unknown>) : null
  switch (event) {
    case 'references.resolved':
      if (Array.isArray(data)) {
        ev.onReferencesResolved?.(data as ResolvedParadigmReference[])
      }
      break
    case 'chat.delta':
      ev.onChatDelta?.(String(d?.text ?? ''))
      break
    case 'source.delta':
      ev.onSourceDelta?.(String(d?.chunk ?? ''))
      break
    case 'source.final':
      ev.onSourceFinal?.(String(d?.source ?? d?.edited_source ?? ''))
      break
    case 'agent.thought':
      ev.onThought?.(String(d?.text ?? ''))
      break
    case 'agent.tool_use':
      ev.onToolUse?.((d as { id?: string; name?: string; args?: unknown }) ?? {})
      break
    case 'agent.tool_result':
      ev.onToolResult?.((d as { id?: string; summary?: string }) ?? {})
      break
    case 'error':
      ev.onError?.((d as DrawAgentError) ?? {})
      break
  }
}

/** Fallback: pull a fenced code block out of the assistant's prose (some turns answer
    with the diagram source in ```…``` instead of source.* events). Returns the extracted
    source + the prose with the block removed. */
export function extractFencedSource(text: string): { source: string; rest: string } | null {
  const m = text.match(/```[\w-]*\r?\n([\s\S]*?)```/)
  if (!m || m.index == null) return null
  const source = m[1].trim()
  if (!source) return null
  const rest = (text.slice(0, m.index) + text.slice(m.index + m[0].length)).trim()
  return { source, rest }
}

/** Stream a draw-agent turn. Resolves when the stream ends (done event / EOF). */
export async function streamDrawAgent(req: DrawAgentRequest, ev: DrawAgentEvents, signal?: AbortSignal): Promise<void> {
  const res = await fetchCsResponse('/api/cs/draw-agent/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
    cache: 'no-store',
    signal,
  })
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => '')
    throw new Error(`${res.status} ${detail.slice(0, 200)}`)
  }
  await readSseStream(res.body, ({ event, data }) => {
    if (event !== 'done') dispatch(event, data, ev)
  })
}
