import { fetchCsResponse } from '@/lib/api'
import type { CaptureBundle } from './captureBundle'
import { readSseStream } from './sse'

/* The ③c AI-edit call. Posts the Capture bundle + instruction to the capability-aware
   backend (POST /api/cs/studio/edit) and returns the edited source (source-backed types)
   or a rationale (visual boards). fetchStudioCapabilities tells the UI whether the backend
   edit endpoint is live and whether the model has vision (ADR-0006). Both degrade quietly
   when the backend isn't deployed yet (the panel falls back to an echo). */

export type StudioEditResult = { editedSource: string | null; rationale: string; visionUsed: boolean }
export type StudioCapabilities = { vision: boolean; model: string }
export type StudioEditStreamError = { message?: string; code?: string; reason?: string; hint?: string }
export type StudioEditEvents = {
  onThought?: (text: string) => void
  onSourceDelta?: (chunk: string, accumulated: string) => void
  onSourceFinal?: (source: string | null, result: StudioEditResult) => void
  onError?: (error: StudioEditStreamError) => void
}

export async function fetchStudioCapabilities(): Promise<StudioCapabilities | null> {
  try {
    const res = await fetchCsResponse('/api/cs/studio/capabilities', { cache: 'no-store' })
    if (!res.ok) return null
    const j = await res.json()
    return { vision: !!j.vision, model: String(j.model ?? '') }
  } catch {
    return null
  }
}

function asRecord(data: unknown): Record<string, unknown> | null {
  if (data == null) return null
  if (typeof data === 'object') return data as Record<string, unknown>
  if (typeof data === 'string') {
    try { return JSON.parse(data) as Record<string, unknown> } catch { return null }
  }
  return null
}

function resultFromPayload(payload: Record<string, unknown> | null): StudioEditResult {
  const edited = typeof payload?.source === 'string' ? payload.source : typeof payload?.edited_source === 'string' ? payload.edited_source : null
  return {
    editedSource: edited,
    rationale: String(payload?.rationale ?? ''),
    visionUsed: !!payload?.vision_used,
  }
}

export async function requestStudioEdit(
  bundle: CaptureBundle,
  instruction: string,
  events: StudioEditEvents = {},
  signal?: AbortSignal,
): Promise<StudioEditResult> {
  const body = {
    file_type: bundle.fileType,
    engine: bundle.engine ?? null,
    source: bundle.source,
    instruction,
    annotations: bundle.annotations.map((a) => ({
      comment: a.comment,
      mark_kind: a.markKind,
      geometry: a.geometry,
      selected_text: a.selectedText ?? null,
    })),
    images: [] as { media_type: string; data_base64: string }[], // populated once vision + image capture lands
  }
  const res = await fetchCsResponse('/api/cs/studio/edit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`${res.status} ${detail.slice(0, 200)}`)
  }
  const contentType = res.headers.get('content-type') ?? ''
  if (!contentType.includes('text/event-stream')) {
    const j = await res.json().catch(() => null)
    return resultFromPayload(j)
  }
  if (!res.body) throw new Error('SSE response did not include a readable body')

  let accumulated = ''
  let finalResult: StudioEditResult | null = null
  let streamError: Error | null = null

  await readSseStream(res.body, ({ event, data }) => {
    const payload = asRecord(data)
    if (event === 'done') return
    if (event === 'agent.thought') {
      events.onThought?.(String(payload?.text ?? ''))
      return
    }
    if (event === 'source.delta') {
      const chunk = String(payload?.chunk ?? '')
      accumulated += chunk
      events.onSourceDelta?.(chunk, accumulated)
      return
    }
    if (event === 'source.final') {
      finalResult = resultFromPayload(payload)
      events.onSourceFinal?.(finalResult.editedSource, finalResult)
      return
    }
    if (event === 'error') {
      const errorPayload = (payload ?? {}) as StudioEditStreamError
      events.onError?.(errorPayload)
      streamError = new Error(errorPayload.message || errorPayload.reason || 'Studio edit stream failed')
    }
  })

  if (streamError) throw streamError
  return finalResult ?? { editedSource: accumulated || null, rationale: '', visionUsed: false }
}
