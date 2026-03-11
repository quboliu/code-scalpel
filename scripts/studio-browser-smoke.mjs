import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')
const baseUrl = process.env.STUDIO_SMOKE_BASE_URL || 'http://localhost:3000'
const projectId = process.env.STUDIO_SMOKE_PROJECT_ID || '96eab938-68c1-464a-a415-389cb6777742'
const loginEmail = process.env.STUDIO_SMOKE_EMAIL || 'admin@codescalpel.local'
const loginPassword = process.env.STUDIO_SMOKE_PASSWORD || 'Admin123456!'
const outputDir = path.join(repoRoot, '.tmp/studio-smoke')
const browserPort = Number(process.env.STUDIO_SMOKE_BROWSER_PORT || '9222')
const browserPath = resolveChromiumPath()
const studioUrl = `${baseUrl}/projects/${projectId}/studio`
const loginUrl = `${baseUrl}/login`

async function main() {
  fs.mkdirSync(outputDir, { recursive: true })
  fs.rmSync(path.join(outputDir, 'chrome-smoke'), { recursive: true, force: true })

  await ensurePageReachable(loginUrl)

  const browser = spawnChromium()
  try {
    await waitForDebugger()

    const loggedOutResult = await runLoggedOutScenario()
    const loggedInResult = await runLoggedInScenario()

    const summary = {
      base_url: baseUrl,
      project_id: projectId,
      browser_path: browserPath,
      generated_at: new Date().toISOString(),
      scenarios: {
        logged_out_redirect: loggedOutResult,
        logged_in_deeplink: loggedInResult,
      },
      passed: loggedOutResult.passed && loggedInResult.passed,
      evidence: {
        logged_out_html: path.join('.tmp/studio-smoke', 'logged-out-redirect.html'),
        logged_in_html: path.join('.tmp/studio-smoke', 'logged-in-studio.html'),
      },
    }

    fs.writeFileSync(path.join(outputDir, 'studio-smoke-result.json'), `${JSON.stringify(summary, null, 2)}\n`)
    console.log(JSON.stringify(summary, null, 2))

    if (!summary.passed) {
      process.exitCode = 1
    }
  } finally {
    await closeBrowser(browser)
  }
}

function resolveChromiumPath() {
  const candidates = [
    process.env.STUDIO_SMOKE_CHROMIUM_BIN,
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
  ].filter(Boolean)

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate
    }
  }

  throw new Error('未找到 Chromium 可执行文件，请设置 STUDIO_SMOKE_CHROMIUM_BIN')
}

async function ensurePageReachable(url) {
  const response = await fetch(url, { redirect: 'manual' })
  if (!response.ok && response.status !== 307 && response.status !== 308) {
    throw new Error(`页面不可达: ${url} status=${response.status}`)
  }
}

function spawnChromium() {
  return spawn(
    browserPath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${browserPort}`,
      `--user-data-dir=${path.join(outputDir, 'chrome-smoke')}`,
      'about:blank',
    ],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
}

async function waitForDebugger() {
  const versionUrl = `http://127.0.0.1:${browserPort}/json/version`
  const startedAt = Date.now()
  while (Date.now() - startedAt < 15000) {
    try {
      const response = await fetch(versionUrl)
      if (response.ok) {
        return
      }
    } catch {}
    await sleep(200)
  }
  throw new Error('Chromium DevTools 调试端口未就绪')
}

async function closeBrowser(browser) {
  if (browser.killed) {
    return
  }
  browser.kill('SIGINT')
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      browser.kill('SIGKILL')
      resolve()
    }, 3000)
    browser.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

async function runLoggedOutScenario() {
  const session = await createSession()
  try {
    await session.navigate(studioUrl)
    await sleep(5000)
    const bodyText = await session.bodyText()
    const finalUrl = await session.url()
    const html = await session.html()
    fs.writeFileSync(path.join(outputDir, 'logged-out-redirect.html'), html)

    return {
      passed: finalUrl.endsWith('/login') && containsAny(bodyText, ['登录', 'Sign In']),
      final_url: finalUrl,
      checks: {
        redirected_to_login: finalUrl.endsWith('/login'),
        login_copy_visible: containsAny(bodyText, ['登录', 'Sign In']),
      },
    }
  } finally {
    await session.close()
  }
}

async function runLoggedInScenario() {
  const session = await createSession()
  try {
    await session.navigate(loginUrl)
    await sleep(1500)
    await session.fillInputByLabel(['邮箱', 'Email'], loginEmail)
    await session.fillInputByLabel(['密码', 'Password'], loginPassword)
    await session.clickButton(['进入控制台', 'Access Dashboard'])
    await sleep(5000)
    await session.evaluate(`localStorage.setItem('locale', 'zh')`)
    await session.navigate(studioUrl)
    await sleep(7000)

    const bodyText = await session.bodyText()
    const finalUrl = await session.url()
    const html = await session.html()
    fs.writeFileSync(path.join(outputDir, 'logged-in-studio.html'), html)

    const runDetail = await openRunDetail(session)
    const artifactDetail = await openArtifactDetail(session)

    return {
      passed:
        finalUrl === studioUrl &&
        containsAny(bodyText, ['知识生成工作台', 'KNOWLEDGE GENERATION STUDIO']) &&
        containsAny(bodyText, ['Workspace Verification Template']) &&
        containsAny(bodyText, ['最近运行', 'Recent Runs']) &&
        containsAny(bodyText, ['最近产物', 'Recent Artifacts']) &&
        containsAny(bodyText, ['最近运行步骤', 'Latest Run Workflow']) &&
        runDetail.passed &&
        artifactDetail.passed,
      final_url: finalUrl,
      checks: {
        studio_visible: containsAny(bodyText, ['知识生成工作台', 'KNOWLEDGE GENERATION STUDIO']),
        template_visible: containsAny(bodyText, ['Workspace Verification Template']),
        recent_runs_visible: containsAny(bodyText, ['最近运行', 'Recent Runs']),
        recent_artifacts_visible: containsAny(bodyText, ['最近产物', 'Recent Artifacts']),
        workflow_visible: containsAny(bodyText, ['最近运行步骤', 'Latest Run Workflow']),
        run_detail_visible: runDetail.passed,
        artifact_detail_visible: artifactDetail.passed,
      },
      detail_pages: {
        run_detail: runDetail,
        artifact_detail: artifactDetail,
      },
    }
  } finally {
    await session.close()
  }
}

async function openRunDetail(session) {
  const runHref = await session.evaluate(`
    (() => {
      const link = [...document.querySelectorAll('a')].find((node) => {
        const href = node.getAttribute('href') || ''
        return href.includes('/studio/runs/')
      })
      return link ? link.getAttribute('href') : ''
    })()
  `)

  if (!runHref) {
    return { passed: false, reason: 'run detail link missing' }
  }

  await session.navigate(`${baseUrl}${runHref}`)
  await sleep(4000)
  const bodyText = await session.bodyText()
  const finalUrl = await session.url()
  fs.writeFileSync(path.join(outputDir, 'run-detail.html'), await session.html())

  return {
    passed:
      finalUrl.includes('/studio/runs/') &&
      containsAny(bodyText, ['运行详情', 'Run Detail']) &&
      containsAny(bodyText, ['请求负载', 'Request Payload']) &&
      containsAny(bodyText, ['执行步骤快照', 'Workflow Snapshot']),
    final_url: finalUrl,
  }
}

async function openArtifactDetail(session) {
  await session.navigate(studioUrl)
  await sleep(3000)
  const artifactHref = await session.evaluate(`
    (() => {
      const link = [...document.querySelectorAll('a')].find((node) => {
        const href = node.getAttribute('href') || ''
        return href.includes('/studio/artifacts/')
      })
      return link ? link.getAttribute('href') : ''
    })()
  `)

  if (!artifactHref) {
    return { passed: false, reason: 'artifact detail link missing' }
  }

  await session.navigate(`${baseUrl}${artifactHref}`)
  await sleep(4000)
  const bodyText = await session.bodyText()
  const finalUrl = await session.url()
  fs.writeFileSync(path.join(outputDir, 'artifact-detail.html'), await session.html())

  return {
    passed:
      finalUrl.includes('/studio/artifacts/') &&
      containsAny(bodyText, ['产物详情', 'Artifact Detail']) &&
      containsAny(bodyText, ['修订链路', 'Revision Lineage']) &&
      containsAny(bodyText, ['内容', 'Content']) &&
      containsAny(bodyText, ['报告', 'Report']) &&
      containsAny(bodyText, ['活动', 'Activity']),
    final_url: finalUrl,
  }
}

async function createSession() {
  const targetResponse = await fetch(`http://127.0.0.1:${browserPort}/json/new?about:blank`, { method: 'PUT' })
  if (!targetResponse.ok) {
    throw new Error(`创建浏览器 target 失败: status=${targetResponse.status}`)
  }
  const target = await targetResponse.json()
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  const pending = new Map()
  const events = []
  let nextId = 1

  socket.onmessage = (event) => {
    const message = JSON.parse(event.data.toString())
    if (message.id) {
      const entry = pending.get(message.id)
      if (!entry) return
      pending.delete(message.id)
      if (message.error) {
        entry.reject(new Error(JSON.stringify(message.error)))
      } else {
        entry.resolve(message.result)
      }
      return
    }
    events.push(message)
  }

  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = reject
  })

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++
      pending.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    })

  await send('Page.enable')
  await send('Runtime.enable')

  return {
    navigate: async (url) => {
      await send('Page.navigate', { url })
      await waitForLoad(events)
    },
    bodyText: async () => {
      const result = await send('Runtime.evaluate', {
        expression: 'document.body.innerText',
        returnByValue: true,
      })
      return result.result.value
    },
    url: async () => {
      const result = await send('Runtime.evaluate', {
        expression: 'location.href',
        returnByValue: true,
      })
      return result.result.value
    },
    html: async () => {
      const result = await send('Runtime.evaluate', {
        expression: 'document.documentElement.outerHTML',
        returnByValue: true,
      })
      return result.result.value
    },
    evaluate: async (expression) => {
      const result = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      })
      return result.result.value
    },
    fillInputByLabel: async (labels, value) => {
      const labelList = JSON.stringify(labels)
      await send('Runtime.evaluate', {
        expression: `
          (() => {
            const labels = ${labelList};
            const allLabels = [...document.querySelectorAll('label')];
            const match = allLabels.find((node) => labels.some((label) => node.innerText.includes(label)));
            const input = match?.querySelector('input');
            if (!input) return false;
            input.focus();
            input.value = ${JSON.stringify(value)};
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            return true;
          })()
        `,
        returnByValue: true,
      })
    },
    clickButton: async (texts) => {
      const textList = JSON.stringify(texts)
      await send('Runtime.evaluate', {
        expression: `
          (() => {
            const texts = ${textList};
            const button = [...document.querySelectorAll('button')].find((node) =>
              texts.some((text) => node.innerText.includes(text))
            );
            if (!button) return false;
            button.click();
            return true;
          })()
        `,
        returnByValue: true,
      })
    },
    close: async () => {
      socket.close()
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 500)
        socket.onclose = () => {
          clearTimeout(timer)
          resolve()
        }
      })
    },
  }
}

async function waitForLoad(events) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < 15000) {
    const index = events.findIndex((event) => event.method === 'Page.loadEventFired')
    if (index >= 0) {
      events.splice(index, 1)
      return
    }
    await sleep(100)
  }
  throw new Error('页面加载超时')
}

function containsAny(text, keywords) {
  return keywords.some((keyword) => text.includes(keyword))
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
