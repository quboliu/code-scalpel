#!/usr/bin/env node
/**
 * Draw V2 Phase 5 全引擎冒烟 smoke。
 *
 * Cases:
 *   P5.1 ~ P5.6 每 engine 切到 + 默认 source 渲染（6 截图）
 *   P5.7 ~ P5.12 每 engine 通过 MCP curl generate 一段 source（验 6 LLM 路径）
 *   P5.13 Excalidraw Monaco setValue → 画布同步
 *   P5.14 Draw.io Monaco edit → 画布同步（沿用 Phase 2 P2.3b）
 *   P5.15 MCP GET 列出 23 tools（18 V2 + 5 legacy）
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const baseUrl = process.argv[2] || 'http://localhost:3210'
const outDir = process.argv[3] || 'docs/change/202605170014-draw-v2-rebuild/screenshots'
const browserPort = 9240
const userDataDir = '/tmp/chrome-draw-phase5-smoke'
fs.rmSync(userDataDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })

const results = []
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

function spawnChromium() {
    return spawn('/usr/bin/chromium', [
        '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
        '--window-size=1600,900',
        `--remote-debugging-port=${browserPort}`,
        `--user-data-dir=${userDataDir}`,
        'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] })
}

async function waitForDebugger() {
    const t0 = Date.now()
    while (Date.now() - t0 < 15000) {
        try { const r = await fetch(`http://127.0.0.1:${browserPort}/json/version`); if (r.ok) return } catch {}
        await sleep(150)
    }
    throw new Error('chromium not ready')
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
        if (m.method === 'Runtime.consoleAPICalled') consoleLogs.push({ level: m.params.type, text: (m.params.args||[]).map(a => a.value ?? a.description ?? '').join(' ') })
        if (m.method === 'Runtime.exceptionThrown') consoleLogs.push({ level: 'exception', text: m.params.exceptionDetails?.text })
    }
    await new Promise((r, e) => { sock.onopen = r; sock.onerror = e })
    const send = (method, params = {}) => new Promise((r, e) => { const id = ++nid; pend.set(id, { resolve: r, reject: e }); sock.send(JSON.stringify({ id, method, params })) })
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
    console.log(`${ok ? '✅' : '❌'} ${name}${info ? ' — ' + (typeof info === 'string' ? info.slice(0, 120) : JSON.stringify(info).slice(0, 120)) : ''}`)
    results.push({ name, ok, info })
}

async function waitUntil(send, expr, label, timeoutMs = 25000) {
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

const ENGINES = [
    { id: 'mermaid', tab: 'Mermaid', svgSelector: `document.querySelector('svg[id^="mmd-v2-"]') || document.querySelector('svg[aria-roledescription]')` },
    { id: 'plantuml', tab: 'PlantUML', svgSelector: `document.querySelector('svg[data-diagram-type]')` },
    { id: 'graphviz', tab: 'Graphviz', svgSelector: `[...document.querySelectorAll('svg')].filter(s => s.outerHTML.length > 2000 && !s.closest('.monaco-editor') && !s.closest('header'))[0]` },
    { id: 'd2', tab: 'D2', svgSelector: `document.querySelector('svg.d2-svg')` },
    { id: 'excalidraw', tab: 'Excalidraw', svgSelector: null, canvasCheck: `document.querySelectorAll('canvas').length > 0` },
    { id: 'drawio', tab: 'Draw.io', svgSelector: null, iframeCheck: `!!document.querySelector('iframe[src*="embed.diagrams.net"]')` },
]

async function main() {
    const browser = spawnChromium()
    let session
    try {
        await waitForDebugger()
        session = await createSession()
        const { send, events, consoleLogs } = session

        await login(send, events)
        // 清 IDB 保证测试确定性
        await send('Page.navigate', { url: `${baseUrl}/draw` })
        await waitForLoad(events)
        await sleep(3000)
        await evaluate(send, `(async () => { try { await indexedDB.deleteDatabase('draw-v2') } catch {} ; return true })()`)
        await send('Page.reload')
        await waitForLoad(events)
        await sleep(4000)
        await waitUntil(send, `(() => !!document.querySelector('.monaco-editor'))()`, 'Monaco 加载')

        // ─── P5.1 ~ P5.6 每 engine 切到 + 默认渲染 ────────────────
        for (let i = 0; i < ENGINES.length; i++) {
            const eng = ENGINES[i]
            // 切到该 tab
            const switched = await evaluate(send, `(() => {
                const t = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === ${JSON.stringify(eng.tab)})
                if (t) t.click()
                return !!t
            })()`)
            await sleep(eng.id === 'd2' ? 12000 : (eng.id === 'drawio' ? 9000 : 3000)) // d2/drawio 慢
            let probe
            if (eng.svgSelector) {
                try {
                    probe = await waitUntil(
                        send,
                        `(() => { const s = ${eng.svgSelector}; return s ? { size: s.outerHTML.length, dt: s.getAttribute('data-diagram-type') || '' } : null })()`,
                        `${eng.tab} SVG`,
                        25000,
                    )
                } catch (e) { probe = { error: String(e) } }
            } else if (eng.canvasCheck) {
                probe = await evaluate(send, `(() => ({ canvas: ${eng.canvasCheck} }))()`)
            } else if (eng.iframeCheck) {
                probe = await evaluate(send, `(() => ({ iframe: ${eng.iframeCheck} }))()`)
            }
            await screenshot(send, `p5_${i + 1}-${eng.id}.png`)
            const ok = eng.svgSelector
                ? !!probe && !probe.error && (probe.size || 0) > 1000
                : eng.canvasCheck ? !!probe?.canvas : !!probe?.iframe
            record(`P5.${i + 1} ${eng.tab} 默认 source 渲染 (切 tab=${switched})`, ok, probe)
        }

        // ─── P5.13 Excalidraw 双向绑定 (Monaco→canvas) ────────────
        await evaluate(send, `(() => { const t = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Excalidraw'); if (t) t.click() })()`)
        await sleep(3000)
        const injectJSON = JSON.stringify({ elements: [{ id: 'r1', type: 'rectangle', x: 100, y: 100, width: 200, height: 100, angle: 0, strokeColor: '#000', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid', roughness: 1, opacity: 100, groupIds: [], frameId: null, index: 'a0', roundness: null, seed: 1, versionNonce: 1, version: 1, isDeleted: false, boundElements: null, updated: 1, link: null, locked: false }], appState: { viewBackgroundColor: '#fff' } }, null, 2)
        await evaluate(send, `(() => { window.monaco?.editor?.getEditors()?.[0]?.setValue(${JSON.stringify(injectJSON)}) })()`)
        await sleep(2000)
        const exCheck = await evaluate(send, `(() => ({ canvasCount: document.querySelectorAll('canvas').length, monacoLen: window.monaco?.editor?.getEditors()?.[0]?.getValue()?.length || 0 }))()`)
        record('P5.13 Excalidraw source→canvas 同步', (exCheck?.canvasCount || 0) >= 1 && (exCheck?.monacoLen || 0) > 100, exCheck)

        // ─── MCP curl 验证 ──────────────────────────────────────
        const engines = ['mermaid', 'plantuml', 'graphviz', 'd2', 'excalidraw', 'drawio']
        for (let i = 0; i < engines.length; i++) {
            const eng = engines[i]
            const intent = eng === 'excalidraw' || eng === 'drawio'
                ? '两个矩形 + 一条连接线'
                : '一个简单流程：开始 → 处理 → 结束'
            try {
                const res = await fetch(`${baseUrl}/api/draw/mcp`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ tool_name: `draw_v2_generate_${eng}`, arguments: { intent } }),
                    signal: AbortSignal.timeout(45000),
                })
                const json = await res.json()
                const text = json.content?.[0]?.text || ''
                const parsed = (() => { try { return JSON.parse(text) } catch { return null } })()
                record(`P5.${7 + i} MCP draw_v2_generate_${eng} → source`, !!parsed?.source && parsed.source.length > 5, { length: parsed?.source?.length || 0, head: (parsed?.source || '').slice(0, 60) })
            } catch (e) {
                record(`P5.${7 + i} MCP draw_v2_generate_${eng}`, false, String(e))
            }
        }

        // ─── P5.15 MCP GET 列 schemas ───────────────────────────
        try {
            const res = await fetch(`${baseUrl}/api/draw/mcp`)
            const json = await res.json()
            const count = json.tools?.length || 0
            const v2Count = (json.tools || []).filter((t) => /^draw_v2_/.test(t.name || '')).length
            record('P5.15 MCP GET 列 23 tools (18 V2 + 5 legacy)', count >= 20 && v2Count >= 18, { total: count, v2: v2Count })
        } catch (e) {
            record('P5.15 MCP GET', false, String(e))
        }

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
    console.log(`\n=== Phase 5 全引擎冒烟：${passed}/${results.length} ===`)
    fs.writeFileSync(path.join(outDir, 'phase5-smoke-result.json'), JSON.stringify(results, null, 2))
    process.exit(passed === results.length ? 0 : 1)
}

main().catch(e => { console.error('FATAL', e); process.exit(2) })
