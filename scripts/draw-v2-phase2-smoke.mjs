#!/usr/bin/env node
/**
 * Draw V2 Phase 2 端到端 smoke 测试：Graphviz / D2 / Draw.io 三个引擎。
 *
 * 验证 case：
 *   P2.1) Graphviz 默认 dot 源码 → 预览栏 SVG（WASM 懒加载）
 *   P2.2) D2 默认源码 → 预览栏 SVG（WASM 懒加载）
 *   P2.3) Draw.io iframe mount → Monaco XML 编辑 → autosave 回灌 source
 *   P2.4) Draw.io iframe init 后 source 不会被错误回写为空
 *
 * 用法：node scripts/draw-v2-phase2-smoke.mjs [baseUrl] [outDir]
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const baseUrl = process.argv[2] || 'http://localhost:3210'
const outDir = process.argv[3] || 'docs/change/202605170014-draw-v2-rebuild/screenshots'
const browserPort = Number(process.env.DRAW_SMOKE_BROWSER_PORT || '9232')
const browserPath = '/usr/bin/chromium'
const userDataDir = '/tmp/chrome-draw-phase2-smoke'
fs.rmSync(userDataDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })

const results = []
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }

function spawnChromium() {
    return spawn(browserPath, [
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
    throw new Error('chromium devtools 未就绪')
}

async function createSession() {
    const targets = await (await fetch(`http://127.0.0.1:${browserPort}/json`)).json()
    const ws = (targets.find((t) => t.type === 'page') || targets[0]).webSocketDebuggerUrl
    const sock = new WebSocket(ws)
    const pend = new Map()
    const events = []
    const consoleLogs = []
    let nid = 0
    sock.onmessage = (e) => {
        const m = JSON.parse(e.data.toString())
        if (m.id && pend.get(m.id)) {
            const p = pend.get(m.id); pend.delete(m.id)
            m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result)
            return
        }
        events.push(m)
        if (m.method === 'Runtime.consoleAPICalled') {
            const text = (m.params?.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ')
            consoleLogs.push({ level: m.params?.type, text })
        }
        if (m.method === 'Runtime.exceptionThrown') {
            consoleLogs.push({ level: 'error', text: m.params?.exceptionDetails?.text ?? 'exception' })
        }
    }
    await new Promise((r, e) => { sock.onopen = r; sock.onerror = e })
    const send = (method, params = {}) => new Promise((r, e) => {
        const id = ++nid; pend.set(id, { resolve: r, reject: e })
        sock.send(JSON.stringify({ id, method, params }))
    })
    await send('Page.enable'); await send('Runtime.enable')
    return { send, events, sock, consoleLogs }
}

async function waitForLoad(events) {
    const t0 = Date.now()
    while (Date.now() - t0 < 30000) {
        if (events.some((e) => e.method === 'Page.loadEventFired')) {
            events.length = 0
            return
        }
        await sleep(120)
    }
}

async function evaluate(send, expression) {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error('eval failed: ' + (r.exceptionDetails.text || JSON.stringify(r.exceptionDetails)))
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

async function waitUntil(send, expr, label, timeoutMs = 30000) {
    const t0 = Date.now()
    while (Date.now() - t0 < timeoutMs) {
        try {
            const v = await evaluate(send, expr)
            if (v) return v
        } catch {}
        await sleep(400)
    }
    throw new Error(`waitUntil 超时：${label}`)
}

async function login(send, events) {
    const email = process.env.DRAW_SMOKE_EMAIL || 'admin@codescalpel.local'
    const password = process.env.DRAW_SMOKE_PASSWORD || 'Admin123456!'
    await send('Page.navigate', { url: `${baseUrl}/login` })
    await waitForLoad(events)
    await sleep(1500)
    await evaluate(send, `(() => {
        const inputs = [...document.querySelectorAll('input')]
        const emailIn = inputs.find(i => i.type === 'email')
        const pwIn = inputs.find(i => i.type === 'password')
        for (const [el, val] of [[emailIn, ${JSON.stringify(email)}], [pwIn, ${JSON.stringify(password)}]]) {
            if (!el) continue
            const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set
            setter.call(el, val)
            el.dispatchEvent(new Event('input', { bubbles: true }))
            el.dispatchEvent(new Event('change', { bubbles: true }))
        }
        return true
    })()`)
    await sleep(300)
    await evaluate(send, `(() => {
        const btn = [...document.querySelectorAll('button')].find(b => /access dashboard|sign in|登录/i.test(b.innerText))
        if (btn) { if (btn.form) { btn.form.requestSubmit(btn) } else { btn.click() } }
        return !!btn
    })()`)
    await sleep(3000)
}

async function clickEngine(send, engineName) {
    return evaluate(send, `(() => {
        const t = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === ${JSON.stringify(engineName)})
        if (t) t.click()
        return !!t
    })()`)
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

        // ─── P2.1 Graphviz ──────────────────────────────────────────────
        const gvOk = await clickEngine(send, 'Graphviz')
        record('切换到 Graphviz tab', !!gvOk)
        await sleep(1000)
        const gvSvg = await waitUntil(
            send,
            `(() => {
                // 只看 > 2000 字节的 svg（排除 lucide icons），且不在 monaco / iframe / nav 内
                const svgs = [...document.querySelectorAll('svg')]
                    .filter(s => s.outerHTML.length > 2000)
                    .filter(s => !s.closest('.monaco-editor'))
                    .filter(s => !s.closest('header'))
                    .filter(s => !s.closest('nav'))
                if (!svgs.length) return null
                // 排序取最大
                svgs.sort((a, b) => b.outerHTML.length - a.outerHTML.length)
                const svg = svgs[0]
                return { tag: svg.tagName, size: svg.outerHTML.length, classList: svg.getAttribute('class') || '' }
            })()`,
            'Graphviz SVG 出现（WASM 懒加载）',
            30000,
        )
        await screenshot(send, 'p2_1-graphviz.png')
        record('P2.1 Graphviz 默认 DOT → SVG', !!gvSvg, JSON.stringify(gvSvg))

        // ─── P2.2 D2 ────────────────────────────────────────────────────
        const d2Ok = await clickEngine(send, 'D2')
        record('切换到 D2 tab', !!d2Ok)
        // D2 WASM 懒加载 + worker 启动需要时间（~10-20s）
        await sleep(12000)
        let d2Svg = null
        try {
            d2Svg = await waitUntil(
                send,
                `(() => {
                    // D2 的 SVG 带 d2-svg 类；优先按类找，兜底 > 2000 字节非 icon
                    const d2 = document.querySelector('svg.d2-svg')
                    if (d2) return { tag: 'svg', size: d2.outerHTML.length, classList: 'd2-svg' }
                    const big = [...document.querySelectorAll('svg')]
                        .filter(s => s.outerHTML.length > 2000)
                        .filter(s => !s.closest('.monaco-editor'))
                        .filter(s => !s.closest('header'))
                        .filter(s => !s.closest('nav'))
                    return big.length ? { tag: 'svg', size: big[0].outerHTML.length, classList: big[0].getAttribute('class')||'' } : null
                })()`,
                'D2 SVG 出现',
                30000,
            )
        } catch (e) {
            // 抓预览栏的错误信息（看到底是 WASM 加载失败还是渲染失败）
            const errMsg = await evaluate(send, `(() => {
                const errEl = [...document.querySelectorAll('pre')].find(p => /error|err|fail/i.test(p.innerText) || p.classList.contains('text-destructive'))
                return errEl ? errEl.innerText.slice(0, 300) : null
            })()`).catch(() => null)
            d2Svg = { error: String(e), previewErr: errMsg }
        }
        await screenshot(send, 'p2_2-d2.png')
        record('P2.2 D2 默认源码 → SVG', !!d2Svg && !d2Svg.error, JSON.stringify(d2Svg))

        // ─── P2.3 Draw.io iframe + Monaco 编辑回灌 ──────────────────────
        const drioOk = await clickEngine(send, 'Draw.io')
        record('切换到 Draw.io tab', !!drioOk)
        await sleep(2000)
        // iframe 应该 mount 到 embed.diagrams.net
        const drioIframe = await evaluate(send, `(() => {
            const iframe = document.querySelector('iframe[src*="embed.diagrams.net"]')
            return iframe ? { src: iframe.src.slice(0, 80) } : null
        })()`)
        await sleep(1000)
        record('P2.3a Draw.io iframe mount', !!drioIframe, JSON.stringify(drioIframe))

        // 等 iframe init（与外网 embed.diagrams.net 通信，~5-8s 不等）
        await sleep(8000)
        await screenshot(send, 'p2_3a-drawio-init.png')

        // 编辑 Monaco XML：把第一个 mxCell 的 value 从 "开始" 改成 "START"
        const editOk = await evaluate(send, `(() => {
            const editors = window.monaco?.editor?.getEditors() || []
            if (!editors.length) return false
            const v = editors[0].getValue()
            if (!v.includes('开始')) return { v: v.slice(0, 100), why: 'no 开始 to replace' }
            const v2 = v.replace('开始', 'START')
            editors[0].setValue(v2)
            return { newLen: v2.length, contained: v2.includes('START') }
        })()`)
        record('Monaco 编辑 XML（替换 "开始" → "START"）', !!editOk?.contained, JSON.stringify(editOk))

        // 等 source → drawio iframe 同步 + autosave 回灌
        await sleep(3000)

        // 校验最终 source 仍然包含 START（autosave 没把它打回去）
        const finalSrc = await evaluate(send, `(() => {
            const editors = window.monaco?.editor?.getEditors() || []
            const v = editors[0]?.getValue() || ''
            return { length: v.length, hasStart: v.includes('START'), hasOriginal: v.includes('开始') }
        })()`)
        record(
            'P2.3b 编辑 source 后 drawio autosave 未覆盖（防环路）',
            !!finalSrc?.hasStart,
            JSON.stringify(finalSrc),
        )
        await screenshot(send, 'p2_3b-drawio-after-edit.png')

        // ─── console errors ────────────────────────────────────────────
        const errs = consoleLogs.filter((l) => l.level === 'error')
        const drawV2Errs = errs.filter(
            (l) =>
                !/RSC payload for http.+\/assistant/.test(l.text) && // 已知无关
                !/preconnect/.test(l.text),
        )
        if (drawV2Errs.length) {
            console.log('\n--- relevant console errors ---')
            for (const l of drawV2Errs.slice(0, 30)) console.log(`  ${l.level}: ${l.text.slice(0, 200)}`)
        } else {
            console.log('\n(无相关 console error)')
        }
    } finally {
        try { session?.sock?.close() } catch {}
        try { browser.kill('SIGTERM') } catch {}
    }

    const passed = results.filter((r) => r.ok).length
    console.log(`\n=== Phase 2 smoke 结果：${passed}/${results.length} ===`)
    fs.writeFileSync(path.join(outDir, 'phase2-smoke-result.json'), JSON.stringify(results, null, 2))
    process.exit(passed === results.length ? 0 : 1)
}

main().catch((e) => { console.error('FATAL', e); process.exit(2) })
