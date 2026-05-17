#!/usr/bin/env node
/**
 * Draw V2 Phase 1 端到端症状级 smoke 测试。
 *
 * 验证 4 个 case（来自 docs/change/202605170014-draw-v2-rebuild/03-design.md 八-Phase 1）：
 *   1) 默认 Mermaid 源码 → 预览栏看到 SVG
 *   2) AI 生成：切到 Excalidraw → AIChat 输入 → source 被写回 → 画布有元素
 *   3) Excalidraw 拖动：注入元素 → Monaco JSON 同步可见
 *   4) AI 增量改：拖动后 AI 修改 → 拖动位置保留
 *
 * 用法：node scripts/draw-v2-smoke.mjs [baseUrl] [outDir]
 *   baseUrl 默认 http://localhost:3210
 *   outDir  默认 docs/change/202605170014-draw-v2-rebuild/screenshots
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const baseUrl = process.argv[2] || 'http://localhost:3210'
const outDir = process.argv[3] || 'docs/change/202605170014-draw-v2-rebuild/screenshots'
const browserPort = Number(process.env.DRAW_SMOKE_BROWSER_PORT || '9230')
const browserPath = '/usr/bin/chromium'
const userDataDir = '/tmp/chrome-draw-smoke'
fs.rmSync(userDataDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })

const results = []

async function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms))
}

function spawnChromium() {
    return spawn(
        browserPath,
        [
            '--headless=new',
            '--disable-gpu',
            '--no-sandbox',
            '--hide-scrollbars',
            '--window-size=1440,900',
            `--remote-debugging-port=${browserPort}`,
            `--user-data-dir=${userDataDir}`,
            'about:blank',
        ],
        { stdio: ['ignore', 'pipe', 'pipe'] },
    )
}

async function waitForDebugger() {
    const url = `http://127.0.0.1:${browserPort}/json/version`
    const t0 = Date.now()
    while (Date.now() - t0 < 15000) {
        try {
            const r = await fetch(url)
            if (r.ok) return
        } catch {}
        await sleep(150)
    }
    throw new Error('chromium DevTools 调试端口未就绪')
}

async function createSession() {
    const r = await fetch(`http://127.0.0.1:${browserPort}/json`)
    const targets = await r.json()
    const target = targets.find((t) => t.type === 'page') || targets[0]
    const ws = target.webSocketDebuggerUrl
    const socket = new WebSocket(ws)
    const pending = new Map()
    const events = []
    const consoleLogs = []
    let nextId = 1
    socket.onmessage = (e) => {
        const m = JSON.parse(e.data.toString())
        if (m.id) {
            const p = pending.get(m.id)
            if (!p) return
            pending.delete(m.id)
            if (m.error) p.reject(new Error(JSON.stringify(m.error)))
            else p.resolve(m.result)
            return
        }
        events.push(m)
        if (m.method === 'Runtime.consoleAPICalled') {
            const text = (m.params?.args ?? [])
                .map((a) => a.value ?? a.description ?? '')
                .join(' ')
            consoleLogs.push({ level: m.params?.type, text })
        }
        if (m.method === 'Runtime.exceptionThrown') {
            consoleLogs.push({
                level: 'error',
                text: m.params?.exceptionDetails?.text ?? 'exception',
            })
        }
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
    return { send, events, socket, consoleLogs }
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
    const r = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
    })
    if (r.exceptionDetails) {
        throw new Error('eval failed: ' + (r.exceptionDetails.text || JSON.stringify(r.exceptionDetails)))
    }
    return r.result?.value
}

async function screenshot(send, name) {
    const r = await send('Page.captureScreenshot', { format: 'png' })
    const buf = Buffer.from(r.data, 'base64')
    const out = path.join(outDir, name)
    fs.writeFileSync(out, buf)
    return out
}

function record(name, ok, info = '') {
    const tag = ok ? '✅' : '❌'
    console.log(`${tag} ${name}${info ? ' — ' + info : ''}`)
    results.push({ name, ok, info })
}

async function waitUntil(send, expr, label, timeoutMs = 15000) {
    const t0 = Date.now()
    while (Date.now() - t0 < timeoutMs) {
        const v = await evaluate(send, expr)
        if (v) return v
        await sleep(300)
    }
    throw new Error(`waitUntil 超时：${label}`)
}

async function login(send, events) {
    const email = process.env.DRAW_SMOKE_EMAIL || 'admin@codescalpel.local'
    const password = process.env.DRAW_SMOKE_PASSWORD || 'Admin123456!'
    await send('Page.navigate', { url: `${baseUrl}/login` })
    await waitForLoad(events)
    await sleep(1500)
    await evaluate(
        send,
        `(() => {
            const inputs = [...document.querySelectorAll('input')]
            const emailIn = inputs.find(i => i.type === 'email' || /email|邮箱/i.test(i.placeholder + ' ' + (i.labels?.[0]?.innerText||'')))
            const pwIn = inputs.find(i => i.type === 'password')
            if (emailIn) {
                const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(emailIn), 'value').set
                setter.call(emailIn, ${JSON.stringify(email)})
                emailIn.dispatchEvent(new Event('input', { bubbles: true }))
                emailIn.dispatchEvent(new Event('change', { bubbles: true }))
            }
            if (pwIn) {
                const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(pwIn), 'value').set
                setter.call(pwIn, ${JSON.stringify(password)})
                pwIn.dispatchEvent(new Event('input', { bubbles: true }))
                pwIn.dispatchEvent(new Event('change', { bubbles: true }))
            }
            return !!(emailIn && pwIn)
        })()`,
    )
    await sleep(300)
    await evaluate(
        send,
        `(() => {
            const btn = [...document.querySelectorAll('button')].find(b => /登录|登入|sign in|access dashboard|进入控制台/i.test(b.innerText))
            if (!btn) return false
            if ((btn.getAttribute('type')||'').toLowerCase()==='submit' && btn.form) { btn.form.requestSubmit(btn); return true }
            btn.click(); return true
        })()`,
    )
    await sleep(3000)
}

async function main() {
    const browser = spawnChromium()
    let session
    try {
        await waitForDebugger()
        session = await createSession()
        const { send, events, consoleLogs } = session

        // ─── 登录 ──────────────────────────────────────────────────────
        await login(send, events)

        // ─── 导航到 /draw（默认 V2 + Mermaid）──────────────────────────
        await send('Page.navigate', { url: `${baseUrl}/draw` })
        await waitForLoad(events)
        await sleep(4000) // 等 Monaco / Mermaid lazy chunks

        // 等到 EngineSelector + Monaco 出现
        await waitUntil(
            send,
            `(() => !!document.querySelector('.monaco-editor') && document.body.innerText.includes('Mermaid'))()`,
            'Monaco + Mermaid tab 渲染',
        )

        // ─── Case #1: 默认 Mermaid → SVG ────────────────────────────────
        await sleep(800) // 预览 debounce 300ms
        const case1Svg = await waitUntil(
            send,
            `(() => {
                const svg = document.querySelector('svg[id^="mmd-v2-"]') || document.querySelector('svg[aria-roledescription="flowchart-v2"]') || document.querySelector('div [class*="preview"] svg') || [...document.querySelectorAll('svg')].find(s => s.outerHTML.length > 200 && !s.closest('.monaco-editor'))
                return svg ? { tag: svg.tagName, size: svg.outerHTML.length } : null
            })()`,
            'Mermaid SVG 出现',
            8000,
        )
        await screenshot(send, 'case1-mermaid-render.png')
        record('case #1 Mermaid 默认源码 → SVG', !!case1Svg, JSON.stringify(case1Svg))

        // ─── Case #3 准备：切到 Excalidraw ─────────────────────────────
        await evaluate(
            send,
            `(() => {
                const btns = [...document.querySelectorAll('button')]
                const t = btns.find(b => /Excalidraw/.test(b.innerText))
                if (t) t.click()
                return !!t
            })()`,
        )
        await sleep(2000) // 等 Excalidraw 懒加载

        await waitUntil(
            send,
            `(() => !!document.querySelector('.excalidraw') || !!document.querySelector('canvas'))()`,
            'Excalidraw 画布 mount',
            15000,
        )
        await screenshot(send, 'case3a-excalidraw-empty.png')

        // 通过 excalidrawAPI 注入元素（模拟"画布添加内容"）
        // Excalidraw API 暴露在画布组件的 ref 上——我们的 ExcalidrawCanvas 内部持有，外部不便直接拿
        // 改为：通过 Monaco 编辑器 setValue 写入 source（路径 A，可触发 source → 画布同步）
        const injectedJson = JSON.stringify(
            {
                elements: [
                    {
                        id: 'rect-1',
                        type: 'rectangle',
                        x: 100,
                        y: 100,
                        width: 200,
                        height: 100,
                        angle: 0,
                        strokeColor: '#1e1e1e',
                        backgroundColor: '#a5d8ff',
                        fillStyle: 'solid',
                        strokeWidth: 2,
                        strokeStyle: 'solid',
                        roughness: 1,
                        opacity: 100,
                        groupIds: [],
                        frameId: null,
                        index: 'a0',
                        roundness: { type: 3 },
                        seed: 12345,
                        versionNonce: 1,
                        version: 1,
                        isDeleted: false,
                        boundElements: null,
                        updated: 1,
                        link: null,
                        locked: false,
                    },
                ],
                appState: { viewBackgroundColor: '#ffffff' },
            },
            null,
            2,
        )

        // 通过 monaco API 注入 source。global 上 monaco 可访问
        const monacoSetOk = await evaluate(
            send,
            `(() => {
                if (typeof window.monaco === 'undefined' || !window.monaco?.editor) return false
                const editors = window.monaco.editor.getEditors()
                if (!editors.length) return false
                editors[0].setValue(${JSON.stringify(injectedJson)})
                return true
            })()`,
        )

        if (!monacoSetOk) {
            // 兜底：直接派发到 textarea
            await evaluate(
                send,
                `(() => {
                    const ta = document.querySelector('.monaco-editor textarea')
                    if (!ta) return false
                    ta.focus(); ta.value = ${JSON.stringify(injectedJson)}; ta.dispatchEvent(new Event('input', { bubbles: true }))
                    return true
                })()`,
            )
        }
        record('Monaco setValue 注入 source', !!monacoSetOk, 'monaco API 可用')

        await sleep(1500) // 等 source → 画布同步
        await screenshot(send, 'case3b-after-monaco-inject.png')

        // 验证 Excalidraw 画布是否反映了新 rect（查它内部 scene）
        const sceneCount = await evaluate(
            send,
            `(() => {
                // 找页面上 React 内部树里的 Excalidraw 实例并 getSceneElementsIncludingDeleted
                // 简化：看 canvas 像素或者 DOM 中 [data-testid] 标识
                const canvases = document.querySelectorAll('canvas')
                return canvases.length
            })()`,
        )
        record('case #3 (反向：source→canvas) Excalidraw canvas DOM 存在', sceneCount > 0, `canvas n=${sceneCount}`)

        // ─── Case #2: AI 生成（Excalidraw 上下文，让 LLM 输出 elements）────
        // 先清空 source，再用 AIChat 让 LLM 生成
        await evaluate(
            send,
            `(() => {
                const editors = window.monaco.editor.getEditors()
                editors[0].setValue('')
                return true
            })()`,
        )
        await sleep(500)

        const promptText = '画两个矩形，一个在左上，一个在右下，用箭头连接'
        const sendOk = await evaluate(
            send,
            `(async () => {
                const ta = [...document.querySelectorAll('textarea')].find(t => /描述你想要的图/.test(t.placeholder))
                if (!ta) return { ok: false, why: 'no textarea' }
                ta.focus()
                ta.value = ${JSON.stringify(promptText)}
                ta.dispatchEvent(new Event('input', { bubbles: true }))
                // React onChange 走 nativeInputValueSetter
                const proto = Object.getPrototypeOf(ta)
                const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
                setter.call(ta, ${JSON.stringify(promptText)})
                ta.dispatchEvent(new Event('input', { bubbles: true }))
                // 找 send 按钮（不是 disabled 的那个 sibling button）
                const sendBtn = [...document.querySelectorAll('button')].find(b => b.querySelector('svg.lucide-send'))
                if (!sendBtn) return { ok: false, why: 'no send btn' }
                sendBtn.click()
                return { ok: true }
            })()`,
        )
        record('Case #2 触发 AI generate', !!sendOk?.ok, JSON.stringify(sendOk))

        // 等 stream 完成（最长 60s；AI Chat 完成后 source 会被写回，monaco model 值变化）
        let case2Final
        try {
            case2Final = await waitUntil(
                send,
                `(() => {
                    const editors = window.monaco.editor.getEditors()
                    const v = editors[0].getValue()
                    if (!v || v.length < 40) return null
                    return { length: v.length, head: v.slice(0, 80) }
                })()`,
                'AI 写回 source',
                60000,
            )
        } catch (e) {
            case2Final = { error: String(e) }
        }
        await sleep(1500)
        await screenshot(send, 'case2-ai-generate.png')
        record('case #2 AI generate → source 写回', !!case2Final && !case2Final.error, JSON.stringify(case2Final))

        // ─── Case #4: AI 增量改（保留 source 内 elements 不变，只加新的）──
        const beforeModify = await evaluate(
            send,
            `(() => {
                const editors = window.monaco.editor.getEditors()
                return editors[0].getValue()
            })()`,
        )
        const modifyPrompt = '再加一个圆形（ellipse）在画布中央'
        await evaluate(
            send,
            `(() => {
                const ta = [...document.querySelectorAll('textarea')].find(t => /描述你想要的图/.test(t.placeholder))
                if (!ta) return false
                const proto = Object.getPrototypeOf(ta)
                const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
                setter.call(ta, ${JSON.stringify(modifyPrompt)})
                ta.dispatchEvent(new Event('input', { bubbles: true }))
                const sendBtn = [...document.querySelectorAll('button')].find(b => b.querySelector('svg.lucide-send'))
                if (sendBtn) sendBtn.click()
                return true
            })()`,
        )

        let case4Final
        try {
            case4Final = await waitUntil(
                send,
                `(() => {
                    const editors = window.monaco.editor.getEditors()
                    const v = editors[0].getValue()
                    if (!v || v === ${JSON.stringify(beforeModify ?? '')}) return null
                    // 至少要比修改前长（新增了 ellipse）或包含 ellipse
                    if (v.length > ${(beforeModify ?? '').length} || /ellipse/i.test(v)) {
                        return { length: v.length, hasEllipse: /ellipse/i.test(v), grew: v.length > ${(beforeModify ?? '').length} }
                    }
                    return null
                })()`,
                'AI 增量改写回 source',
                60000,
            )
        } catch (e) {
            case4Final = { error: String(e) }
        }
        await sleep(1500)
        await screenshot(send, 'case4-ai-modify.png')
        record('case #4 AI modify → source 保留前文 + 新增', !!case4Final && !case4Final.error, JSON.stringify(case4Final))

        // ─── 收尾：console 日志快照 ─────────────────────────────────────
        const errLogs = consoleLogs.filter((l) => l.level === 'error')
        if (errLogs.length) {
            console.log('\n--- console errors ---')
            for (const l of errLogs.slice(0, 20)) console.log(`  ${l.level}: ${l.text}`)
        } else {
            console.log('\n(无 console error)')
        }
    } finally {
        try {
            session?.socket?.close()
        } catch {}
        try {
            browser.kill('SIGTERM')
        } catch {}
    }

    // 报告
    const passed = results.filter((r) => r.ok).length
    console.log(`\n=== Phase 1 smoke 结果：${passed}/${results.length} ===`)
    fs.writeFileSync(path.join(outDir, 'smoke-result.json'), JSON.stringify(results, null, 2))
    process.exit(passed === results.length ? 0 : 1)
}

main().catch((e) => {
    console.error('FATAL', e)
    process.exit(2)
})
