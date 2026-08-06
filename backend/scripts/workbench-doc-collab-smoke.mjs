// Workbench Doc Stage 8 collaborator permission smoke.
//
// Usage:
//   WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 \
//   node scripts/workbench-doc-collab-smoke.mjs

const API_BASE = process.env.WORKBENCH_DOC_API_BASE ?? 'http://localhost:8080/api/v1'
const smokeRunId = `workbench-doc-collab-smoke-${Date.now()}`
const results = []

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!ok) throw new Error(`${name}${detail ? `: ${detail}` : ''}`)
}

async function main() {
  const owner = await registerSmokeUser('owner')
  const viewer = await registerSmokeUser('viewer')
  const editor = await registerSmokeUser('editor')
  record('registered smoke users', Boolean(owner.token && viewer.token && editor.token), '')

  const draft = await api(owner.token, '/doc-creation/drafts', {
    method: 'POST',
    body: {
      title: 'Stage 8 Collab Smoke',
      markdown: '# Stage 8 Collab Smoke\n\nowner draft',
      content: {},
      tags: ['creation-draft', 'collab-smoke'],
    },
    expect: [201],
  })
  const documentId = draft.document?.id
  record('owner created draft', Boolean(documentId), documentId)

  await api(viewer.token, `/doc-creation/drafts/${documentId}`, { expect: [404] })
  record('viewer denied before share', true)

  await api(owner.token, `/doc-creation/drafts/${documentId}/collaborators`, {
    method: 'POST',
    body: { user_id: viewer.user.id, role: 'viewer' },
    expect: [201],
  })
  await api(owner.token, `/doc-creation/drafts/${documentId}/collaborators`, {
    method: 'POST',
    body: { user_id: editor.user.id, role: 'editor' },
    expect: [201],
  })
  record('owner added viewer and editor', true)

  const collaborators = await api(owner.token, `/doc-creation/drafts/${documentId}/collaborators`)
  record('owner lists collaborators', collaborators.total === 2, String(collaborators.total ?? 0))

  const viewerDrafts = await api(viewer.token, '/doc-creation/drafts')
  record('viewer sees shared draft in list', viewerDrafts.drafts?.some((item) => item.id === documentId), '')
  const viewed = await api(viewer.token, `/doc-creation/drafts/${documentId}`)
  record('viewer can read shared draft', viewed.document?.id === documentId, viewed.document?.id ?? '')
  await api(viewer.token, `/doc-creation/drafts/${documentId}`, {
    method: 'PATCH',
    body: { markdown: '# Viewer edit should fail' },
    expect: [403],
  })
  record('viewer cannot edit shared draft', true)

  const edited = await api(editor.token, `/doc-creation/drafts/${documentId}`, {
    method: 'PATCH',
    body: { markdown: '# Editor edit\n\nshared update' },
  })
  record('editor can edit shared draft', edited.current_revision?.markdown_snapshot?.includes('shared update'), edited.current_revision?.id ?? '')

  await api(editor.token, `/doc-creation/drafts/${documentId}/collaborators`, {
    method: 'POST',
    body: { user_id: viewer.user.id, role: 'editor' },
    expect: [404],
  })
  record('editor cannot manage collaborators', true)

  await api(owner.token, `/doc-creation/drafts/${documentId}/collaborators/${viewer.user.id}`, {
    method: 'DELETE',
    expect: [204],
  })
  await api(viewer.token, `/doc-creation/drafts/${documentId}`, { expect: [404] })
  record('removed viewer loses access', true)

  console.log(`PASS result: pass=${results.length} fail=0 total=${results.length}`)
}

async function registerSmokeUser(label) {
  for (let attempt = 1; attempt <= 8; attempt += 1) {
    const response = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `${smokeRunId}-${label}@example.test`,
        password: 'Admin123456!',
        display_name: `Workbench Doc ${label}`,
      }),
    })
    const text = await response.text()
    if (response.ok) {
      return JSON.parse(text)
    }
    if (response.status !== 429 || attempt === 8) {
      throw new Error(`register ${label} failed: HTTP ${response.status} ${text.slice(0, 300)}`)
    }
    await sleep(2500)
  }
  throw new Error(`register ${label} failed after retries`)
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
