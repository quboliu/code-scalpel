/* Studio ST 驱动器：直驱真实部署栈的三条 AI 管线（draw-agent SSE / doc-creation /
   studio-edit SSE），并提供 studio 草稿 fixture 的建/删。全部走 bearer（后端
   /api/v1），与 UI 消费同一契约；UI 捕获链的用例（B-UI/D 组）另用 Playwright 页面。 */

export const API = process.env.ST_API_URL || 'http://localhost:8080/api/v1'

export type SSEEvent = { event: string; data: any }

export async function login(): Promise<string> {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: process.env.ST_EMAIL || 'admin@codescalpel.local',
      password: process.env.ST_PASSWORD || 'Admin123456!',
    }),
  })
  if (!res.ok) throw new Error(`login ${res.status}`)
  const j = (await res.json()) as any
  const token = j.token || j.data?.token
  if (!token) throw new Error('login returned no token')
  return token
}

async function readSSE(res: Response): Promise<SSEEvent[]> {
  const events: SSEEvent[] = []
  const dec = new TextDecoder()
  let buf = ''
  for await (const chunk of res.body as any) {
    buf += dec.decode(chunk, { stream: true })
    let idx
    while ((idx = buf.indexOf('\n\n')) >= 0) {
      const frame = buf.slice(0, idx)
      buf = buf.slice(idx + 2)
      const ev = /^event: (.+)$/m.exec(frame)?.[1]
      const dataRaw = frame
        .split('\n')
        .filter((l) => l.startsWith('data: '))
        .map((l) => l.slice(6))
        .join('')
      if (!ev) continue
      let data: any = dataRaw
      try {
        data = JSON.parse(dataRaw)
      } catch {
        /* keep raw */
      }
      events.push({ event: ev, data })
    }
  }
  return events
}

export type DrawResult = {
  events: SSEEvent[]
  finalSource: string
  chatText: string
  toolCalls: { name: string; args: any }[]
  toolResults: any[]
  errors: string[]
  seconds: number
}

export type DrawAnnotation = {
  kind: string
  region: { x: number; y: number; w: number; h: number }
  comment: string
  selected_text?: string | null
  targets?: { cell_id: string; cell_kind?: string; confidence?: number }[]
}

export async function runDrawTask(
  token: string,
  req: {
    engine: string
    message: string
    source?: string
    diagram_set_id?: string
    annotations?: DrawAnnotation[]
    conversation_id?: string
  },
): Promise<DrawResult> {
  const started = Date.now()
  const res = await fetch(`${API}/draw-agent/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({ conversation_id: crypto.randomUUID(), ...req }),
  })
  if (!res.ok) throw new Error(`draw-agent ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const events = await readSSE(res)
  const result: DrawResult = {
    events,
    finalSource: '',
    chatText: '',
    toolCalls: [],
    toolResults: [],
    errors: [],
    seconds: (Date.now() - started) / 1000,
  }
  for (const { event, data } of events) {
    if (event === 'source.final') result.finalSource = data?.source ?? ''
    if (event === 'chat.delta') result.chatText += data?.text ?? data?.content ?? data?.delta ?? ''
    if (event === 'agent.tool_use') result.toolCalls.push({ name: data?.tool_name, args: data?.args })
    if (event === 'agent.tool_result') {
      result.toolResults.push(data)
      if (data?.is_error) result.errors.push(String(data?.preview ?? data?.output ?? '').slice(0, 400))
    }
    if (event === 'error') result.errors.push(JSON.stringify(data).slice(0, 400))
  }
  return result
}

/* ---------- studio 草稿 fixture ---------- */

export type StudioNode = { id: string; kind: string; name: string; ref_id: string | null; engine: string | null }

export async function createDraft(
  token: string,
  kind: 'document' | 'diagram',
  opts: { name: string; engine?: string },
): Promise<StudioNode> {
  const res = await fetch(`${API}/studio/drafts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ parent_id: null, kind, name: opts.name, engine: opts.engine }),
  })
  if (!res.ok) throw new Error(`create draft ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return (await res.json()) as StudioNode
}

export async function deleteNode(token: string, id: string) {
  await fetch(`${API}/studio/nodes/${id}?delete_ref=true`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
}

export async function setDocumentMarkdown(token: string, documentId: string, markdown: string) {
  const res = await fetch(`${API}/documents/${documentId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ markdown }),
  })
  if (!res.ok) throw new Error(`patch document ${res.status}`)
}

export async function getDocumentMarkdown(token: string, documentId: string): Promise<string> {
  const res = await fetch(`${API}/documents/${documentId}`, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error(`get document ${res.status}`)
  return ((await res.json()) as any).markdown ?? ''
}

export async function setDiagramSource(token: string, diagramId: string, source: string) {
  const res = await fetch(`${API}/diagrams/${diagramId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ source }),
  })
  if (!res.ok) throw new Error(`patch diagram ${res.status}`)
}

/* ---------- doc-creation 管线 ---------- */

export type SelectionAnchor = { type: 'text_context_v1'; selected_text: string; prefix: string; suffix: string }

export async function runDocTask(
  token: string,
  req: {
    targetDocumentId: string
    goal: string
    operationIntent?: 'rewrite_document' | 'replace_range'
    selectionAnchor?: SelectionAnchor
  },
): Promise<{ previewMarkdown: string; proposalId: string }> {
  const planRes = await fetch(`${API}/doc-creation/plans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      goal: req.goal,
      target_document_id: req.targetDocumentId,
      output_language: 'zh',
      apply_mode: 'confirm',
      operation_intent: req.operationIntent,
      selection_anchor: req.selectionAnchor,
    }),
  })
  if (!planRes.ok) throw new Error(`create plan ${planRes.status}: ${(await planRes.text()).slice(0, 300)}`)
  const plan = (await planRes.json()) as any
  const genRes = await fetch(`${API}/doc-creation/plans/${plan.id}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({}),
  })
  if (!genRes.ok) throw new Error(`generate ${genRes.status}: ${(await genRes.text()).slice(0, 300)}`)
  const gen = (await genRes.json()) as any
  const proposal = gen.proposal ?? gen
  return { previewMarkdown: proposal.preview_markdown ?? '', proposalId: proposal.id }
}

/* ---------- studio-edit 管线 ---------- */

export async function runStudioEdit(
  token: string,
  req: {
    file_type: string
    engine?: string
    source: string
    instruction: string
    annotations?: { comment: string; mark_kind: string; geometry: { x: number; y: number; w: number; h: number }; selected_text?: string | null }[]
  },
): Promise<{ editedSource: string; errors: string[]; events: SSEEvent[] }> {
  const res = await fetch(`${API}/studio/edit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({ annotations: [], images: [], ...req }),
  })
  if (!res.ok) throw new Error(`studio/edit ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const events = await readSSE(res)
  let edited = ''
  const errors: string[] = []
  for (const { event, data } of events) {
    if (event === 'source.final') edited = data?.edited_source ?? data?.source ?? ''
    if (event === 'error') errors.push(JSON.stringify(data).slice(0, 300))
  }
  return { editedSource: edited, errors, events }
}
