// Workbench Doc Stage 1 browser smoke.
//
// Usage:
//   WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 \
//   WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 \
//   node scripts/workbench-doc-smoke.mjs

import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const puppeteerPath = path.resolve('web/app/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const { default: puppeteer } = await import(pathToFileURL(puppeteerPath).href)

const FRONTEND = process.env.WORKBENCH_DOC_FRONTEND ?? 'http://localhost:3000'
const API_BASE = process.env.WORKBENCH_DOC_API_BASE ?? 'http://localhost:8080/api/v1'
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium'
const OUT_DIR = path.resolve('.tmp/workbench-doc-smoke')
const smokeRunId = `workbench-doc-smoke-${Date.now()}`
const results = []

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
}

function skip(name, detail = '') {
  results.push({ name, ok: true, skipped: true, detail })
  console.log(`SKIP ${name}${detail ? `: ${detail}` : ''}`)
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true })

  const browser = await puppeteer.launch({
    executablePath: CHROMIUM,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1440, height: 920 },
  })

  const page = await browser.newPage()
  page.on('pageerror', (err) => console.error('[pageerror]', err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error('[console error]', msg.text().slice(0, 300))
  })

  try {
    const token = await registerSmokeUser()
    await seedBrowserToken(page, token)
    record('registered clean smoke user', Boolean(token))
    if (!token) throw new Error('login token missing')

    const manualProbe = await probeManualFirstEmptyState(page)
    record('manual-first empty inputs visible', manualProbe === 'present', manualProbe)

    const draft = await createRevisionFixture(token)
    record('created revision fixture', Boolean(draft.id), draft.title)

    await page.goto(`${FRONTEND}/workbench/doc`, { waitUntil: 'networkidle2', timeout: 30000 })
    await selectDraft(page, draft.id)
    await page.screenshot({ path: path.join(OUT_DIR, '01-workbench-doc.png') })

    const titleVisible = await bodyIncludes(page, draft.title)
    record('fixture draft selected in workbench', titleVisible, draft.title)

    const viewClicked = await clickButtonByText(page, '查看')
    record('revision snapshot button clicked', viewClicked)
    await sleep(500)
    record('revision snapshot visible', await bodyIncludes(page, '版本快照'))

    const compareClicked = await clickButtonByText(page, '对比当前', { requireEnabled: true })
    record('revision compare button clicked', compareClicked)
    await sleep(500)
    record('revision compare visible', await bodyIncludes(page, '对比当前版本'))
    await page.screenshot({ path: path.join(OUT_DIR, '02-revision-compare.png') })
  } finally {
    await browser.close()
  }

  await fs.writeFile(path.join(OUT_DIR, 'result.json'), `${JSON.stringify({ smokeRunId, results }, null, 2)}\n`)
  if (results.some((item) => !item.ok)) process.exitCode = 1
}

async function registerSmokeUser() {
  const response = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `${smokeRunId}@example.test`,
      password: 'Admin123456!',
      display_name: 'Workbench Doc Smoke',
    }),
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`register smoke user failed: HTTP ${response.status} ${text.slice(0, 300)}`)
  }
  const payload = JSON.parse(text)
  return payload.token || ''
}

async function seedBrowserToken(page, token) {
  await page.goto(`${FRONTEND}/login`, { waitUntil: 'domcontentloaded', timeout: 20000 })
  await page.evaluate((value) => {
    localStorage.setItem('token', value)
  }, token)
}

async function probeManualFirstEmptyState(page) {
  await page.goto(`${FRONTEND}/workbench/doc`, { waitUntil: 'networkidle2', timeout: 30000 })
  await sleep(1000)
  const emptyVisible = await bodyIncludes(page, '暂无创作草稿')
  if (!emptyVisible) return 'absent'

  const hasTitleInput = await page.$('input[aria-label="草稿标题"]')
  const hasMarkdownInput = await page.$('textarea[aria-label="草稿正文"]')
  return hasTitleInput && hasMarkdownInput ? 'present' : 'missing'
}

async function createRevisionFixture(token) {
  const title = `${smokeRunId} revision fixture`
  const created = await api(token, '/doc-creation/drafts', {
    method: 'POST',
    body: { title, markdown: '# Workbench Doc Smoke\n\nversion one' },
  })
  const id = created.document.id
  await api(token, `/doc-creation/drafts/${id}`, {
    method: 'PATCH',
    body: { markdown: '# Workbench Doc Smoke\n\nversion two' },
  })
  await api(token, `/doc-creation/drafts/${id}`, {
    method: 'PATCH',
    body: { markdown: '# Workbench Doc Smoke\n\nversion three' },
  })
  return { id, title }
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
  if (!response.ok) {
    throw new Error(`${options.method ?? 'GET'} ${pathName} failed: HTTP ${response.status} ${text.slice(0, 300)}`)
  }
  return text ? JSON.parse(text) : {}
}

async function selectDraft(page, draftId) {
  await page.waitForSelector('select[aria-label="选择草稿"]', { timeout: 10000 })
  await page.select('select[aria-label="选择草稿"]', draftId)
  await sleep(1200)
}

async function clickButtonByText(page, text, options = {}) {
  return page.evaluate(
    ({ text, requireEnabled }) => {
      const buttons = [...document.querySelectorAll('button')]
      const button = buttons.find((item) => {
        const matched = (item.textContent ?? '').includes(text)
        if (!matched) return false
        if (requireEnabled && item.disabled) return false
        return true
      })
      if (!button) return false
      button.click()
      return true
    },
    { text, requireEnabled: Boolean(options.requireEnabled) },
  )
}

async function bodyIncludes(page, text) {
  return page.evaluate((needle) => document.body.innerText.includes(needle), text)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
