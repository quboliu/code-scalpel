// Workbench Doc Stage 5 publish-to-Space smoke.
//
// Usage:
//   WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 \
//   node scripts/workbench-doc-publish-smoke.mjs

const API_BASE = process.env.WORKBENCH_DOC_API_BASE ?? 'http://localhost:8080/api/v1'
const smokeRunId = `workbench-doc-publish-smoke-${Date.now()}`
const publishPath = `docs/${smokeRunId}.md`
const secondaryPublishPath = `docs/${smokeRunId}-secondary.md`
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
      description: 'Workbench Doc publish smoke target',
      visibility: 'private',
      source_type: 'zip_upload',
    },
    expect: [201],
  })
  record('created target project', Boolean(project.id), project.id)

  const secondaryProject = await api(token, '/projects', {
    method: 'POST',
    body: {
      name: `${smokeRunId}-secondary`,
      description: 'Workbench Doc publish smoke secondary target',
      visibility: 'private',
      source_type: 'zip_upload',
    },
    expect: [201],
  })
  record('created secondary project', Boolean(secondaryProject.id), secondaryProject.id)

  const draft = await api(token, '/doc-creation/drafts', {
    method: 'POST',
    body: {
      title: 'Stage 5 Publish Smoke',
      markdown: '# Stage 5 Publish Smoke\n\nmanual seed',
      content: {},
      tags: ['creation-draft', 'publish-smoke'],
    },
    expect: [201],
  })
  const documentId = draft.document?.id
  record('created workbench draft', Boolean(documentId), documentId)

  const plan = await api(token, '/doc-creation/plans', {
    method: 'POST',
    body: {
      goal: '追加一段用于 Space 发布验证的内容',
      target_document_id: documentId,
      output_language: 'zh',
      source_project_ids: [],
      operation_intent: 'append_section',
      apply_mode: 'auto',
      web_policy: 'off',
      plan_json: {
        ui_mode: 'live',
        trace_level: 'visible',
      },
    },
    expect: [201],
  })
  record('created auto apply plan', Boolean(plan.id), plan.id)

  await api(token, `/doc-creation/plans/${plan.id}/confirm`, { method: 'POST' })
  record('confirmed plan', true, plan.id)

  const generated = await api(token, `/doc-creation/plans/${plan.id}/generate`, {
    method: 'POST',
    expect: [201],
  })
  const proposal = generated.proposal
  record('generated and applied proposal', proposal?.status === 'applied', proposal?.status ?? '')

  const revisions = await api(token, `/doc-creation/drafts/${documentId}/revisions`)
  const currentRevision = revisions.revisions?.[0]
  record('loaded current revision', Boolean(currentRevision?.id), currentRevision?.id ?? '')

  const published = await api(token, `/doc-creation/drafts/${documentId}/publish`, {
    method: 'POST',
    body: {
      project_id: project.id,
      path: publishPath,
      revision_id: currentRevision.id,
      visibility: 'project',
      overwrite: false,
    },
    expect: [200, 201],
  })
  const publishedMetadata = metadataOf(published.space_item)
  record('published item source kind', published.space_item?.source_kind === 'generated', published.space_item?.source_kind ?? '')
  record('published item path', published.space_item?.path === publishPath, published.space_item?.path ?? '')
  record('published metadata source', publishedMetadata.source === 'workbench_doc', publishedMetadata.source ?? '')
  record('published metadata document id', publishedMetadata.document_id === documentId, publishedMetadata.document_id ?? '')
  record(
    'published metadata revision id',
    publishedMetadata.document_revision_id === currentRevision.id,
    publishedMetadata.document_revision_id ?? '',
  )
  record('published metadata proposal id', publishedMetadata.proposal_id === proposal.id, publishedMetadata.proposal_id ?? '')

  const content = await api(token, `/projects/${project.id}/space/content?path=${encodeURIComponent(publishPath)}`)
  record('space content loaded', content.item?.id === published.space_item?.id, content.item?.id ?? '')
  record('space content matches revision', content.content === currentRevision.markdown_snapshot, `${content.content?.length ?? 0} bytes`)

  const secondaryPublished = await api(token, `/doc-creation/drafts/${documentId}/publish`, {
    method: 'POST',
    body: {
      project_id: secondaryProject.id,
      path: secondaryPublishPath,
      revision_id: currentRevision.id,
      visibility: 'project',
      overwrite: false,
    },
    expect: [200, 201],
  })
  const secondaryMetadata = metadataOf(secondaryPublished.space_item)
  record('published same revision to secondary project', secondaryPublished.space_item?.path === secondaryPublishPath, secondaryPublished.space_item?.path ?? '')
  record('secondary metadata document id', secondaryMetadata.document_id === documentId, secondaryMetadata.document_id ?? '')
  record('secondary metadata revision id', secondaryMetadata.document_revision_id === currentRevision.id, secondaryMetadata.document_revision_id ?? '')

  const conflict = await api(token, `/doc-creation/drafts/${documentId}/publish`, {
    method: 'POST',
    body: {
      project_id: project.id,
      path: publishPath,
      revision_id: currentRevision.id,
      visibility: 'project',
      overwrite: false,
    },
    expect: [409],
  })
  record('duplicate publish conflicts', Boolean(conflict.error), conflict.error ?? '')

  await api(token, `/doc-creation/drafts/${documentId}`, {
    method: 'PATCH',
    body: {
      markdown: '# Stage 5 Publish Smoke\n\nmanual overwrite body',
    },
  })
  const updatedRevisions = await api(token, `/doc-creation/drafts/${documentId}/revisions`)
  const updatedRevision = updatedRevisions.revisions?.[0]
  record('loaded overwrite revision', Boolean(updatedRevision?.id && updatedRevision.id !== currentRevision.id), updatedRevision?.id ?? '')

  const overwritten = await api(token, `/doc-creation/drafts/${documentId}/publish`, {
    method: 'POST',
    body: {
      project_id: project.id,
      path: publishPath,
      revision_id: updatedRevision.id,
      visibility: 'private',
      overwrite: true,
    },
    expect: [200, 201],
  })
  record('overwrite keeps same item', overwritten.space_item?.id === published.space_item?.id, overwritten.space_item?.id ?? '')
  record('overwrite creates new revision', overwritten.space_revision?.id !== published.space_revision?.id, overwritten.space_revision?.id ?? '')
  record('overwrite visibility updated', overwritten.space_item?.visibility === 'private', overwritten.space_item?.visibility ?? '')

  const overwrittenContent = await api(token, `/projects/${project.id}/space/content?path=${encodeURIComponent(publishPath)}`)
  record('overwrite content updated', overwrittenContent.content.includes('manual overwrite body'), `${overwrittenContent.content?.length ?? 0} bytes`)

  console.log(`PASS result: pass=${results.length} fail=0 total=${results.length}`)
}

async function registerSmokeUser() {
  const response = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `${smokeRunId}@example.test`,
      password: 'Admin123456!',
      display_name: 'Workbench Doc Publish Smoke',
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

function metadataOf(item) {
  const metadata = item?.metadata
  if (!metadata) return {}
  if (typeof metadata === 'string') {
    try {
      return JSON.parse(metadata)
    } catch {
      return {}
    }
  }
  return metadata
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
