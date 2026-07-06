/**
 * Unified SSE stream parser — single source of truth for all SSE consumption
 * (Cody / Draw Agent / Studio / Agent sessions).
 *
 * Replaces three independent implementations:
 *  - lib/studio/sse.ts (readSseStream, callback-based, raw string data)
 *  - api.ts (inline async generators in cody.stream / explainStream / agent.stream)
 *  - workbench/draw/hooks/useDrawAgentChat.ts (parseSSEFrame, callback-based)
 *
 * Exposed as an async generator for maximum flexibility: callers can
 * `for await (const ev of parseSseStream(body))` or wrap in a callback adapter.
 */

export type SseEvent = {
    event: string
    /** JSON-parsed if valid, raw string otherwise. */
    data: unknown
}

function parseFrame(frame: string): SseEvent | null {
    let event = ''
    const dataLines: string[] = []
    for (const rawLine of frame.split('\n')) {
        const line = rawLine.trimEnd()
        if (!line || line.startsWith(':')) continue
        if (line.startsWith('event:')) {
            event = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).replace(/^ /, ''))
        }
    }
    if (!event) return null
    const raw = dataLines.join('\n')
    let data: unknown = raw
    if (raw) {
        try {
            data = JSON.parse(raw)
        } catch {
            // keep raw string
        }
    }
    return { event, data }
}

export async function* parseSseStream(
    body: ReadableStream<Uint8Array>,
): AsyncGenerator<SseEvent> {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let buf = ''

    for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        buf = buf.replace(/\r\n/g, '\n')
        let sep = buf.indexOf('\n\n')
        while (sep >= 0) {
            const frame = buf.slice(0, sep)
            buf = buf.slice(sep + 2)
            const parsed = parseFrame(frame)
            if (parsed) yield parsed
            sep = buf.indexOf('\n\n')
        }
    }

    const tail = (buf + decoder.decode()).trim()
    if (tail) {
        const parsed = parseFrame(tail)
        if (parsed) yield parsed
    }
}

/**
 * Callback adapter for legacy consumers that expect `onEvent(ev)` style.
 * Drop-in replacement for the old `readSseStream(body, onEvent)`.
 */
export async function readSseStream(
    body: ReadableStream<Uint8Array>,
    onEvent: (event: SseEvent) => void,
): Promise<void> {
    for await (const ev of parseSseStream(body)) {
        onEvent(ev)
    }
}
