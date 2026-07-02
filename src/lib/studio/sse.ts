export type SseEvent = {
  event: string
  data: string
}

function parseFrame(frame: string): SseEvent | null {
  let event = 'message'
  const data: string[] = []
  for (const rawLine of frame.split(/\r?\n/)) {
    const line = rawLine.trimEnd()
    if (!line || line.startsWith(':')) continue
    if (line.startsWith('event:')) {
      event = line.slice(6).trim()
    } else if (line.startsWith('data:')) {
      data.push(line.slice(5).replace(/^ /, ''))
    }
  }
  if (!event && data.length === 0) return null
  return { event, data: data.join('\n') }
}

export async function readSseStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: SseEvent) => void,
): Promise<void> {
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
      if (parsed) onEvent(parsed)
      sep = buf.indexOf('\n\n')
    }
  }

  const tail = (buf + decoder.decode()).trim()
  if (tail) {
    const parsed = parseFrame(tail)
    if (parsed) onEvent(parsed)
  }
}
