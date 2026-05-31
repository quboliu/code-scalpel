// Workbench Doc Stage 9 citation/evidence smoke.
//
// Usage:
//   WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 \
//   node scripts/workbench-doc-citation-smoke.mjs

const API_BASE = process.env.WORKBENCH_DOC_API_BASE ?? 'http://localhost:8080/api/v1'
const smokeRunId = `workbench-doc-citation-smoke-${Date.now()}`
const results = []

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!ok) throw new Error(`${name}${detail ? `: ${detail}` : ''}`)
}

async function main() {
  const token = await registerSmokeUser()
  record('registered clean smoke user', Boolean(token))

  const project = await api(token, '/projects', {
    method: 'POST',
    body: {
      name: smokeRunId,
      description: 'Workbench Doc citation smoke source project',
      visibility: 'private',
      source_type: 'zip_upload',
    },
    expect: [201],
  })
  record('created source project', Boolean(project.id), project.id)

  const draft = await api(token, '/doc-creation/drafts', {
    method: 'POST',
    body: {
      title: 'Stage 9 Citation Smoke',
      markdown: '# Stage 9 Citation Smoke\n\nmanual seed',
      content: {},
      tags: ['creation-draft', 'citation-smoke'],
    },
    expect: [201],
  })
  const documentId = draft.document?.id
  record('created workbench draft', Boolean(documentId), documentId)

  const plan = await api(token, '/doc-creation/plans', {
    method: 'POST',
    body: {
      goal: '追加一段带引用的验证内容',
      target_document_id: documentId,
      output_language: 'zh',
      source_project_ids: [project.id],
      operation_intent: 'append_section',
      apply_mode: 'auto',
      web_policy: 'off',
      plan_json: {
        ui_mode: 'live',
        trace_level: 'visible',
        citation_smoke: true,
      },
    },
    expect: [201],
  })
  record('created citation plan', Boolean(plan.id), plan.id)

  await api(token, `/doc-creation/plans/${plan.id}/confirm`, { method: 'POST' })
  const generated = await api(token, `/doc-creation/plans/${plan.id}/generate`, {
    method: 'POST',
    expect: [201],
  })
  const proposal = generated.proposal
  record('generated proposal applied', proposal?.status === 'applied', proposal?.status ?? '')
  record('proposal markdown has citation section', proposal?.preview_markdown?.includes('## 引用与证据'), '')
  record('proposal markdown has footnote marker', proposal?.preview_markdown?.includes('[^wd-1]'), '')
  record('proposal markdown has footnote definition', proposal?.preview_markdown?.includes('[^wd-1]:'), '')

  const trace = await api(token, `/doc-creation/proposals/${proposal.id}/trace`)
  const refs = Array.isArray(trace.evidence_refs) ? trace.evidence_refs : []
  record('trace returns evidence refs', refs.length >= 1, String(refs.length))
  record('trace evidence has citation id', refs.some((ref) => ref?.citation_id === 'wd-1'), '')
  record('trace evidence has card title', refs.some((ref) => typeof ref?.title === 'string' && ref.title.length > 0), '')

  const revisions = await api(token, `/doc-creation/drafts/${documentId}/revisions`)
  const currentRevision = revisions.revisions?.[0]
  record('revision markdown keeps citation', currentRevision?.markdown_snapshot?.includes('[^wd-1]:'), currentRevision?.id ?? '')

  console.log(`PASS result: pass=${results.length} fail=0 total=${results.length}`)
}

async function registerSmokeUser() {
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    const response = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `${smokeRunId}@example.test`,
        password: 'Admin123456!',
        display_name: 'Workbench Doc Citation Smoke',
      }),
    })
    const text = await response.text()
    if (response.ok) {
      return JSON.parse(text).token
    }
    if (response.status !== 429 || attempt === 8) {
      throw new Error(`register smoke user failed: HTTP ${response.status} ${text.slice(0, 300)}`)
    }
    await sleep(2500)
  }
  throw new Error('register smoke user failed after retries')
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
