// Workbench Doc Stage 6 Doc/Draw integration smoke.
//
// Usage:
//   WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 \
//   node scripts/workbench-doc-draw-smoke.mjs

const API_BASE = process.env.WORKBENCH_DOC_API_BASE ?? 'http://localhost:8080/api/v1'
const smokeRunId = `workbench-doc-draw-smoke-${Date.now()}`
const results = []

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!ok) throw new Error(`${name}${detail ? `: ${detail}` : ''}`)
}

async function main() {
  const token = await registerSmokeUser()
  record('registered clean smoke user', Boolean(token))

  const sourceDiagram = await findOrCreateDiagram(token)
  record('prepared source diagram set', Boolean(sourceDiagram.id), `${sourceDiagram.engine} ${sourceDiagram.id}`)

  const draft = await api(token, '/doc-creation/drafts', {
    method: 'POST',
    body: {
      title: 'Stage 6 Doc Draw Smoke',
      markdown: '# Stage 6 Doc Draw Smoke\n\nbase document',
      content: {},
      tags: ['creation-draft', 'doc-draw-smoke'],
    },
    expect: [201],
  })
  const documentId = draft.document?.id
  record('created workbench draft', Boolean(documentId), documentId)

  const generated = await generateAutoProposal(token, documentId, sourceDiagram.id, '生成带图表的架构章节')
  const proposal = generated.proposal
  record('generated proposal applied', proposal?.status === 'applied', proposal?.status ?? '')
  record('proposal contains diagram marker', proposal.preview_markdown.includes('workbench-doc-diagram:'), '')
  record('proposal contains diagram fence', proposal.preview_markdown.includes(`\`\`\`${sourceDiagram.engine}`), sourceDiagram.engine)

  const revisions = await api(token, `/doc-creation/drafts/${documentId}/revisions`)
  const currentRevision = revisions.revisions?.[0]
  record('current revision contains diagram marker', currentRevision?.markdown_snapshot?.includes('workbench-doc-diagram:'), currentRevision?.id ?? '')

  const saved = await api(token, `/doc-creation/proposals/${proposal.id}/diagrams`, {
    method: 'POST',
    body: {
      diagram_index: 0,
      name: `${smokeRunId} saved diagram`,
      tags: ['stage6-smoke'],
    },
    expect: [201],
  })
  record('saved diagram source kind', saved.diagram_set?.source_kind === 'ai_generated', saved.diagram_set?.source_kind ?? '')
  record('saved diagram engine', saved.diagram_set?.engine === sourceDiagram.engine, saved.diagram_set?.engine ?? '')
  record('saved diagram version body', saved.diagram_set_version?.template_body?.includes('flowchart'), `${saved.diagram_set_version?.template_body?.length ?? 0} bytes`)
  record('saved diagram block source', saved.diagram_block?.source?.includes('flowchart'), '')

  const versions = await api(token, `/diagrams/${saved.diagram_set.id}/versions`)
  record('saved diagram version listed', versions.versions?.some((item) => item.id === saved.diagram_set_version.id), saved.diagram_set_version.id)

  const reused = await generateAutoProposal(token, documentId, saved.diagram_set.id, '复用已保存图表资产')
  record('saved diagram reusable in doc plan', reused.proposal?.status === 'applied', reused.proposal?.status ?? '')
  record('reused proposal contains saved diagram marker', reused.proposal?.preview_markdown?.includes(saved.diagram_set.id), saved.diagram_set.id)

  console.log(`PASS result: pass=${results.length} fail=0 total=${results.length}`)
}

async function generateAutoProposal(token, documentId, diagramSetId, goal) {
  const plan = await api(token, '/doc-creation/plans', {
    method: 'POST',
    body: {
      goal,
      target_document_id: documentId,
      output_language: 'zh',
      source_project_ids: [],
      operation_intent: 'append_section',
      apply_mode: 'auto',
      web_policy: 'off',
      plan_json: {
        ui_mode: 'live',
        trace_level: 'visible',
        diagram_set_ids: [diagramSetId],
      },
    },
    expect: [201],
  })
  await api(token, `/doc-creation/plans/${plan.id}/confirm`, { method: 'POST' })
  return api(token, `/doc-creation/plans/${plan.id}/generate`, {
    method: 'POST',
    expect: [201],
  })
}

async function findOrCreateDiagram(token) {
  const listed = await api(token, '/diagrams?page_size=50')
  const existing = (listed.items ?? []).find((item) => item.engine === 'mermaid' && item.source && item.source_kind === 'builtin')
  if (existing) return existing

  return api(token, '/diagrams', {
    method: 'POST',
    body: {
      name: `${smokeRunId} source diagram`,
      engine: 'mermaid',
      source: 'flowchart TD\nA[Doc] --> B[Draw]\nB --> C[Diagram Set]',
      description: 'Stage 6 smoke fallback source diagram',
      tags: [{ tag: 'stage6-smoke', weight: 1 }],
    },
    expect: [201],
  })
}

async function registerSmokeUser() {
  const response = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `${smokeRunId}@example.test`,
      password: 'Admin123456!',
      display_name: 'Workbench Doc Draw Smoke',
    }),
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`register smoke user failed: HTTP ${response.status} ${text.slice(0, 300)}`)
  }
  const payload = JSON.parse(text)
  return payload.token || ''
}

async function api(token, pathName, options = {}) {
  const response = await fetch(`${API_BASE}${pathName}`, {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  const text = await response.text()
  const expected = options.expect ?? [200]
  if (!expected.includes(response.status)) {
    throw new Error(`${options.method ?? 'GET'} ${pathName} failed: HTTP ${response.status} ${text.slice(0, 500)}`)
  }
  return text ? JSON.parse(text) : {}
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
