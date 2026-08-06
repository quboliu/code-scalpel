// Workbench Doc Stage 10 template generalization smoke.
//
// Usage:
//   WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 \
//   node scripts/workbench-doc-template-smoke.mjs

import { randomUUID } from 'node:crypto'

const API_BASE = process.env.WORKBENCH_DOC_API_BASE ?? 'http://localhost:8080/api/v1'
const smokeRunId = `workbench-doc-template-smoke-${Date.now()}`
const results = []

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!ok) throw new Error(`${name}${detail ? `: ${detail}` : ''}`)
}

async function main() {
  const token = await registerSmokeUser()
  record('registered clean smoke user', Boolean(token))

  const leakedProjectId = randomUUID()
  const leakedDiagramId = randomUUID()
  const markdown = `# Concrete Project Template\n\n项目 ${leakedProjectId} 的结论 [^wd-1]\n\n<!-- workbench-doc-diagram: ${leakedDiagramId} -->\n\`\`\`mermaid\nflowchart TD\nA-->B\n\`\`\`\n\n## 引用与证据\n\n本文生成时使用以下系统证据：项目 [^wd-1]。\n\n[^wd-1]: 项目来源 ${leakedProjectId}`

  const draft = await api(token, '/doc-creation/drafts', {
    method: 'POST',
    body: {
      title: 'Stage 10 Template Smoke',
      markdown,
      content: {},
      tags: ['creation-draft', 'template-smoke'],
    },
    expect: [201],
  })
  const documentId = draft.document?.id
  record('created workbench draft', Boolean(documentId), documentId)

  const created = await api(token, `/doc-creation/drafts/${documentId}/templates`, {
    method: 'POST',
    body: {
      name: `Template Smoke ${Date.now()}`,
      slug: smokeRunId,
      description: 'Created from Workbench Doc smoke',
      sanitize: true,
      tags: ['template-smoke'],
    },
    expect: [201],
  })
  const version = created.template_version
  record('created private template', created.template?.visibility === 'private', created.template?.slug ?? '')
  record('created template version', Boolean(version?.id), version?.id ?? '')
  record('template title generalized', version?.body_markdown?.includes('# {{ title }}'), '')
  record('template removed source project id', !version?.body_markdown?.includes(leakedProjectId), '')
  record('template removed diagram marker', !version?.body_markdown?.includes('workbench-doc-diagram'), '')
  record('template removed citation footnote', !version?.body_markdown?.includes('[^wd-1]:'), '')
  record('template sanitizer reports markers', Array.isArray(created.removed_markers) && created.removed_markers.length > 0, String(created.removed_markers?.length ?? 0))

  const templates = await api(token, '/doc-creation/templates')
  record('template appears in list', templates.templates?.some((item) => item.id === version.id), String(templates.total ?? 0))

  const plan = await api(token, '/doc-creation/plans', {
    method: 'POST',
    body: {
      goal: '使用保存后的模板生成验证计划',
      output_language: 'zh',
      source_project_ids: [],
      document_template_version_id: version.id,
      operation_intent: 'create',
      apply_mode: 'confirm',
      web_policy: 'off',
      plan_json: { ui_mode: 'live', trace_level: 'visible', template_smoke: true },
    },
    expect: [201],
  })
  record('plan can use generated template', plan.document_template_version_id === version.id, plan.id ?? '')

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
        display_name: 'Workbench Doc Template Smoke',
      }),
    })
    const text = await response.text()
    if (response.ok) return JSON.parse(text).token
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
