#!/usr/bin/env node
/**
 * Draw V2 Phase 3 端到端 smoke 测试：PlantUML (服务端渲染走 /api/draw/render)。
 *
 * 验证 case：
 *   P3.1) PlantUML tab 显示 + 默认 source → /api/draw/render → SVG 出现
 *   P3.2) Monaco 编辑 source → 预览自动重渲染（debounce 后新 SVG）
 *
 * 用法：node scripts/draw-v2-phase3-smoke.mjs [baseUrl] [outDir]
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const baseUrl = process.argv[2] || 'http://localhost:3210'
const outDir = process.argv[3] || 'docs/change/202605170014-draw-v2-rebuild/screenshots'
const browserPort = 9234
const userDataDir = '/tmp/chrome-draw-phase3-smoke'
fs.rmSync(userDataDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })

const results = []
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

function spawnChromium() {
    return spawn('/usr/bin/chromium', [
        '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
        '--window-size=1440,900',
        `--remote-debugging-port=${browserPort}`,
        `--user-data-dir=${userDataDir}`,
        'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] })
}

async function waitForDebugger() {
    const url = `http://127.0.0.1:${browserPort}/json/version`
    const t0 = Date.now()
    while (Date.now() - t0 < 15000) {
        try { const r = await fetch(url); if (r.ok) return } catch {}
        await sleep(150)
    }
    throw new Error('chromium devtools not ready')
}

async function createSession() {
    const targets = await (await fetch(`http://127.0.0.1:${browserPort}/json`)).json()
    const ws = (targets.find(t => t.type === 'page') || targets[0]).webSocketDebuggerUrl
    const sock = new WebSocket(ws)
    const pend = new Map(); const events = []; const consoleLogs = []
    let nid = 0
    sock.onmessage = e => {
        const m = JSON.parse(e.data.toString())
        if (m.id && pend.get(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return }
        events.push(m)
        if (m.method === 'Runtime.consoleAPICalled') {
            const text = (m.params.args||[]).map(a => a.value ?? a.description ?? '').join(' ')
            consoleLogs.push({ level: m.params.type, text })
        }
        if (m.method === 'Runtime.exceptionThrown') consoleLogs.push({ level: 'exception', text: m.params.exceptionDetails?.text })
    }
    await new Promise((r, e) => { sock.onopen = r; sock.onerror = e })
    const send = (method, params = {}) => new Promise((r, e) => { const id = ++nid; pend.set(id, {resolve:r,reject:e}); sock.send(JSON.stringify({id, method, params})) })
    await send('Page.enable'); await send('Runtime.enable')
    return { send, events, sock, consoleLogs }
}

async function waitForLoad(events) {
    const t0 = Date.now()
    while (Date.now() - t0 < 30000) {
        if (events.some(e => e.method === 'Page.loadEventFired')) { events.length = 0; return }
        await sleep(120)
    }
}

async function evaluate(send, expression) {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error('eval failed: ' + (r.exceptionDetails.text || ''))
    return r.result?.value
}

async function screenshot(send, name) {
    const r = await send('Page.captureScreenshot', { format: 'png' })
    fs.writeFileSync(path.join(outDir, name), Buffer.from(r.data, 'base64'))
}

function record(name, ok, info = '') {
    console.log(`${ok ? '✅' : '❌'} ${name}${info ? ' — ' + info : ''}`)
    results.push({ name, ok, info })
}

async function waitUntil(send, expr, label, timeoutMs = 20000) {
    const t0 = Date.now()
    while (Date.now() - t0 < timeoutMs) {
        try { const v = await evaluate(send, expr); if (v) return v } catch {}
        await sleep(400)
    }
    throw new Error(`waitUntil 超时：${label}`)
}

async function login(send, events) {
    await send('Page.navigate', { url: `${baseUrl}/login` })
    await waitForLoad(events)
    await sleep(1500)
    await evaluate(send, `(() => {
        const inputs = [...document.querySelectorAll('input')]
        for (const [el, val] of [[inputs.find(i => i.type === 'email'), 'admin@codescalpel.local'], [inputs.find(i => i.type === 'password'), 'Admin123456!']]) {
            const s = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
            s.call(el, val); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}))
        }
        const btn = [...document.querySelectorAll('button')].find(b => /access dashboard|sign in|登录/i.test(b.innerText))
        if (btn.form) btn.form.requestSubmit(btn); else btn.click()
    })()`)
    await sleep(3000)
}

async function main() {
    const browser = spawnChromium()
    let session
    try {
        await waitForDebugger()
        session = await createSession()
        const { send, events, consoleLogs } = session

        await login(send, events)
        await send('Page.navigate', { url: `${baseUrl}/draw` })
        await waitForLoad(events)
        await sleep(4000)
        await waitUntil(send, `(() => !!document.querySelector('.monaco-editor'))()`, 'Monaco 加载')

        // ─── P3.1 切到 PlantUML + 默认 source 渲染 ──────────────────────
        const switchOk = await evaluate(send, `(() => {
            const t = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'PlantUML')
            if (t) t.click()
            return !!t
        })()`)
        record('切换到 PlantUML tab', !!switchOk)
        await sleep(2500) // 给 server render 时间（debounce 300ms + 网络 + 渲染）

        const pumlSvg = await waitUntil(
            send,
            `(() => {
                // PlantUML SVG 自带 data-diagram-type 属性
                const svg = document.querySelector('svg[data-diagram-type]') || [...document.querySelectorAll('svg')].filter(s => s.outerHTML.length > 1500 && !s.closest('.monaco-editor') && !s.closest('header'))[0]
                return svg ? { size: svg.outerHTML.length, type: svg.getAttribute('data-diagram-type') || '' } : null
            })()`,
            'PlantUML SVG 出现',
            25000,
        )
        await screenshot(send, 'p3_1-plantuml.png')
        record('P3.1 PlantUML 默认 source → /api/draw/render → SVG', !!pumlSvg && pumlSvg.size > 1500, JSON.stringify(pumlSvg))

        // ─── P3.2 编辑 source → 重渲染 ──────────────────────────────────
        const beforeSize = pumlSvg?.size || 0
        const editOk = await evaluate(send, `(() => {
            const editors = window.monaco?.editor?.getEditors() || []
            if (!editors.length) return false
            const newSource = '@startuml\\nactor User\\nUser -> System: Click\\nSystem -> Database: Write\\nDatabase --> System: OK\\nSystem --> User: Done\\n@enduml'
            editors[0].setValue(newSource)
            return true
        })()`)
        record('Monaco 替换为新 PlantUML source', !!editOk)
        await sleep(3000) // server 渲染

        const afterSvg = await waitUntil(
            send,
            `(() => {
                const svg = document.querySelector('svg[data-diagram-type]')
                if (!svg) return null
                const text = svg.textContent || ''
                return { size: svg.outerHTML.length, hasUser: /User/.test(text), hasDatabase: /Database/.test(text) }
            })()`,
            'PlantUML 重渲染',
            25000,
        )
        await screenshot(send, 'p3_2-plantuml-edited.png')
        record(
            'P3.2 编辑 source → 自动重渲染（含新 actor 名）',
            !!afterSvg && afterSvg.hasUser && afterSvg.hasDatabase,
            JSON.stringify(afterSvg),
        )

        // ─── /api/draw/render cache 命中验证 ────────────────────────────
        const cacheCheck = await evaluate(send, `(async () => {
            const res = await fetch('/api/draw/render', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ engine: 'plantuml', source: '@startuml\\nactor User\\nUser -> System: Click\\nSystem -> Database: Write\\nDatabase --> System: OK\\nSystem --> User: Done\\n@enduml', format: 'svg' }),
            })
            return { ok: res.ok, status: res.status, cache: res.headers.get('x-render-cache') }
        })()`)
        record('P3.3 /api/draw/render cache 命中 (X-Render-Cache: hit)', cacheCheck?.cache === 'hit', JSON.stringify(cacheCheck))

        // console errors
        const errs = consoleLogs.filter(l => l.level === 'error')
            .filter(l => !/RSC payload for http.+\/assistant/.test(l.text))
            .filter(l => !/preconnect/.test(l.text))
        if (errs.length) {
            console.log('\n--- relevant console errors ---')
            for (const l of errs.slice(0, 10)) console.log(`  ${l.level}: ${(l.text||'').slice(0, 200)}`)
        } else {
            console.log('\n(无相关 console error)')
        }
    } finally {
        try { session?.sock?.close() } catch {}
        try { browser.kill('SIGTERM') } catch {}
    }
    const passed = results.filter(r => r.ok).length
    console.log(`\n=== Phase 3 smoke 结果：${passed}/${results.length} ===`)
    fs.writeFileSync(path.join(outDir, 'phase3-smoke-result.json'), JSON.stringify(results, null, 2))
    process.exit(passed === results.length ? 0 : 1)
}

main().catch(e => { console.error('FATAL', e); process.exit(2) })
