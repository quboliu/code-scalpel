// Workbench Doc Stage 7 preset smoke.
//
// Usage:
//   WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 \
//   node scripts/workbench-doc-preset-smoke.mjs

const API_BASE = process.env.WORKBENCH_DOC_API_BASE ?? 'http://localhost:8080/api/v1'
const smokeRunId = `workbench-doc-preset-smoke-${Date.now()}`
const results = []

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!ok) throw new Error(`${name}${detail ? `: ${detail}` : ''}`)
}

async function main() {
  const token = await registerSmokeUser()
  record('registered clean smoke user', Boolean(token))

  const draft = await api(token, '/doc-creation/drafts', {
    method: 'POST',
    body: {
      title: 'Stage 7 Preset Smoke',
      markdown: '# Stage 7 Preset Smoke\n\nbase document',
      content: {},
      tags: ['creation-draft', 'preset-smoke'],
    },
    expect: [201],
  })
  const documentId = draft.document?.id
  record('created workbench draft', Boolean(documentId), documentId)

  const plan = await api(token, '/doc-creation/plans', {
    method: 'POST',
    body: {
      goal: '生成可复用的验证章节',
      target_document_id: documentId,
      output_language: 'zh',
      source_project_ids: [],
      operation_intent: 'append_section',
      apply_mode: 'auto',
      web_policy: 'off',
      plan_json: {
        ui_mode: 'live',
        trace_level: 'visible',
        preset_smoke: true,
      },
    },
    expect: [201],
  })
  record('created source plan', Boolean(plan.id), plan.id)

  const preset = await api(token, '/doc-creation/presets', {
    method: 'POST',
    body: {
      from_plan_id: plan.id,
      name: `${smokeRunId} preset`,
      tags: ['stage7-smoke'],
    },
    expect: [201],
  })
  record('saved preset from plan', Boolean(preset.id), preset.id)
  record('preset copied goal', preset.goal === plan.goal, preset.goal)
  record('preset copied plan_json', preset.plan_json?.preset_smoke === true, JSON.stringify(preset.plan_json ?? {}))

  const duplicate = await api(token, '/doc-creation/presets', {
    method: 'POST',
    body: {
      from_plan_id: plan.id,
      name: preset.name,
    },
    expect: [400],
  })
  record('duplicate preset rejected', Boolean(duplicate.error), duplicate.error ?? '')

  const listed = await api(token, '/doc-creation/presets')
  record('preset listed', listed.presets?.some((item) => item.id === preset.id), String(listed.total ?? 0))

  const used = await api(token, `/doc-creation/presets/${preset.id}/use`, {
    method: 'POST',
    body: {
      target_document_id: documentId,
    },
    expect: [201],
  })
  record('used preset creates new plan', Boolean(used.plan?.id && used.plan.id !== plan.id), used.plan?.id ?? '')
  record('used plan keeps preset goal', used.plan?.goal === plan.goal, used.plan?.goal ?? '')

  await api(token, `/doc-creation/plans/${used.plan.id}/confirm`, { method: 'POST' })
  const generated = await api(token, `/doc-creation/plans/${used.plan.id}/generate`, {
    method: 'POST',
    expect: [201],
  })
  record('used preset plan generates', generated.proposal?.status === 'applied', generated.proposal?.status ?? '')

  await api(token, `/doc-creation/presets/${preset.id}`, { method: 'DELETE', expect: [204] })
  const afterDelete = await api(token, '/doc-creation/presets')
  record('deleted preset removed from list', !afterDelete.presets?.some((item) => item.id === preset.id), String(afterDelete.total ?? 0))

  console.log(`PASS result: pass=${results.length} fail=0 total=${results.length}`)
}

async function registerSmokeUser() {
  const response = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `${smokeRunId}@example.test`,
      password: 'Admin123456!',
      display_name: 'Workbench Doc Preset Smoke',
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
