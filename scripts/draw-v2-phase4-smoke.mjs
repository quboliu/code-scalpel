#!/usr/bin/env node
/**
 * Draw V2 Phase 4 端到端 smoke 测试：模板库 / IndexedDB / 导出 / Monaco 高亮 / AIChat 增强。
 *
 * 验证 case：
 *   P4.1 ProjectSidebar 渲染（空态）
 *   P4.2 DiagramLibrary 打开 + 含 20+ 模板
 *   P4.3 点击 ER 模板（mermaid 引擎）→ source 切换 + 引擎切换 + 预览渲染 ER 图
 *   P4.4 新建项目 → sidebar 出现一条
 *   P4.5 IndexedDB 持久化：编辑 source → 重新进入 page → source 恢复
 *   P4.6 Monaco 语法高亮：mermaid 关键字 (flowchart) 不是默认黑色
 *   P4.7 导出菜单：点 SVG → 下载 blob
 *   P4.8 AIChat: 含 markdown 渲染容器
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const baseUrl = process.argv[2] || 'http://localhost:3210'
const outDir = process.argv[3] || 'docs/change/202605170014-draw-v2-rebuild/screenshots'
const browserPort = 9236
const userDataDir = '/tmp/chrome-draw-phase4-smoke'
fs.rmSync(userDataDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })

const results = []
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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
    throw new Error('chromium devtools not ready')
}

async function createSession() {
    const targets = await (await fetch(`http://127.0.0.1:${browserPort}/json`)).json()
    const ws = (targets.find((t) => t.type === 'page') || targets[0]).webSocketDebuggerUrl
    const sock = new WebSocket(ws)
    const pend = new Map(); const events = []; const consoleLogs = []
    let nid = 0
    sock.onmessage = (e) => {
        const m = JSON.parse(e.data.toString())
        if (m.id && pend.get(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return }
        events.push(m)
        if (m.method === 'Runtime.consoleAPICalled') {
            const text = (m.params.args||[]).map(a => a.value ?? a.description ?? '').join(' ')
            consoleLogs.push({ level: m.params.type, text })
        }
        if (m.method === 'Runtime.exceptionThrown') {
            consoleLogs.push({ level: 'exception', text: m.params.exceptionDetails?.text })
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
        if (events.some((e) => e.method === 'Page.loadEventFired')) { events.length = 0; return }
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

        // ─── 先清空 IndexedDB 保证测试可重复 ─────────────────────
        await send('Page.navigate', { url: `${baseUrl}/draw` })
        await waitForLoad(events)
        await sleep(2500)
        await evaluate(send, `(async () => {
            try { await indexedDB.deleteDatabase('draw-v2') } catch {}
            return true
        })()`)
        // 删 db 后刷新一次，让组件重新 mount
        await send('Page.reload')
        await waitForLoad(events)
        await sleep(3500)
        await waitUntil(send, `(() => !!document.querySelector('.monaco-editor'))()`, 'Monaco 加载')

        // ─── P4.1 ProjectSidebar 空态 ──────────────────────────
        const sidebarEmpty = await evaluate(send, `(() => {
            const tag = [...document.querySelectorAll('div')].find(d => /项目 \\(0\\)/.test(d.innerText) && d.children.length < 8)
            return tag ? { found: true, text: tag.innerText.slice(0, 50) } : null
        })()`)
        record('P4.1 ProjectSidebar 空态 "项目 (0)"', !!sidebarEmpty, JSON.stringify(sidebarEmpty))

        // ─── P4.2 DiagramLibrary 打开 + 计数 ────────────────────
        const openLib = await evaluate(send, `(() => {
            const b = [...document.querySelectorAll('button')].find(b => /模板库 \\(\\d+\\)/.test(b.innerText))
            if (b) b.click()
            return b ? b.innerText : null
        })()`)
        await sleep(800)
        record('P4.2a 模板库按钮存在 + 点开', !!openLib, openLib || '')
        // 总数 = 按钮上的数字（all categories）；不要只看当前分类
        const totalCount = parseInt(/\((\d+)\)/.exec(openLib || '')?.[1] || '0', 10)
        record('P4.2b 模板库总数 ≥20', totalCount >= 20, `total=${totalCount}`)
        await screenshot(send, 'p4_2-library.png')

        // ─── P4.3 切到"数据建模" tab，点击 ER 模板 ───────────────
        await evaluate(send, `(() => {
            const tab = [...document.querySelectorAll('button')].find(b => b.innerText.trim().startsWith('数据建模'))
            if (tab) tab.click()
        })()`)
        await sleep(500)
        const clickEr = await evaluate(send, `(() => {
            const cards = [...document.querySelectorAll('[class*="grid"] button')]
            const er = cards.find(c => /ER 图/.test(c.innerText))
            if (er) er.click()
            return er ? { found: true, text: er.innerText.slice(0, 60) } : null
        })()`)
        record('P4.3a 点击 ER 模板', !!clickEr, JSON.stringify(clickEr))
        await sleep(1500)
        const afterEr = await evaluate(send, `(() => {
            const monaco = window.monaco?.editor?.getEditors()?.[0]
            const v = monaco?.getValue() || ''
            const engineLabel = document.body.innerText.match(/Mermaid|PlantUML|Graphviz|D2|Excalidraw|Draw\\.io/g)
            return { sourceHead: v.slice(0, 80), hasErDiagram: /erDiagram/.test(v), engines: engineLabel?.slice(0, 3) }
        })()`)
        record('P4.3b source 替换为 ER 模板 (含 erDiagram)', !!afterEr?.hasErDiagram, JSON.stringify(afterEr))

        // 等预览渲染
        await sleep(2500)
        await screenshot(send, 'p4_3-er-rendered.png')

        // ─── P4.4 新建项目 ──────────────────────────────────────
        await evaluate(send, `(() => {
            const btn = [...document.querySelectorAll('button[title="新建项目"]')]
            if (btn[0]) btn[0].click()
        })()`)
        await sleep(1500)
        const afterCreate = await evaluate(send, `(() => {
            const tag = [...document.querySelectorAll('div')].find(d => /项目 \\(1\\)/.test(d.innerText) && d.children.length < 8)
            return tag ? { count: 1, text: tag.innerText.slice(0, 60) } : null
        })()`)
        record('P4.4 新建项目后 sidebar 显示 "项目 (1)"', !!afterCreate, JSON.stringify(afterCreate))

        // ─── P4.5 IndexedDB 持久化：编辑 → 刷新 → 恢复 ─────────
        await evaluate(send, `(() => {
            const ed = window.monaco?.editor?.getEditors()?.[0]
            if (ed) ed.setValue('erDiagram\\n    CUSTOMER ||--o{ ORDER : places\\n    PERSISTED_TOKEN { string note }\\n')
        })()`)
        await sleep(1500) // 等 1s debounce save
        await sleep(500)
        // 刷新页面
        await send('Page.reload')
        await waitForLoad(events)
        await sleep(3500)
        // 等 Monaco + projects 加载好
        await waitUntil(send, `(() => !!document.querySelector('.monaco-editor') && /项目 \\(1\\)/.test(document.body.innerText))()`, '项目列表恢复', 12000)
        // 点击第一个项目
        await evaluate(send, `(() => {
            const card = [...document.querySelectorAll('div')].find(d => d.className && /cursor-pointer/.test(d.className))
            if (card) card.click()
        })()`)
        await sleep(2500)
        const persisted = await evaluate(send, `(() => {
            const v = window.monaco?.editor?.getEditors()?.[0]?.getValue() || ''
            return { hasPersisted: /PERSISTED_TOKEN/.test(v), len: v.length }
        })()`)
        record('P4.5 IndexedDB 持久化 → 重载后含 PERSISTED_TOKEN', !!persisted?.hasPersisted, JSON.stringify(persisted))

        // ─── P4.6 Monaco 高亮：mermaid 关键字应有 syntax token ──
        const highlight = await evaluate(send, `(() => {
            // 找带颜色的 token（mtk + 数字）
            const monacoBox = document.querySelector('.monaco-editor')
            if (!monacoBox) return null
            const tokens = [...monacoBox.querySelectorAll('.view-line span.mtk1, .view-line span[class*="mtk"]')]
            const distinct = new Set(tokens.map(t => t.className))
            return { tokenSpans: tokens.length, classCount: distinct.size, sample: [...distinct].slice(0, 5) }
        })()`)
        record('P4.6 Monaco 显示多种 token class (语法高亮启用)', (highlight?.classCount ?? 0) >= 2, JSON.stringify(highlight))

        // ─── P4.7 导出菜单 ──────────────────────────────────────
        await evaluate(send, `(() => {
            const b = [...document.querySelectorAll('button')].find(b => /导出/.test(b.innerText))
            if (b) b.click()
        })()`)
        await sleep(500)
        const exportMenu = await evaluate(send, `(() => {
            const opts = [...document.querySelectorAll('button')].filter(b => /^(SVG|PNG|PDF)$/.test(b.innerText.trim()))
            return { count: opts.length, labels: opts.map(b => b.innerText.trim()) }
        })()`)
        record('P4.7a 导出菜单含 SVG/PNG/PDF', exportMenu?.count === 3, JSON.stringify(exportMenu))

        // 点 SVG —— 拦截 createObjectURL（更可靠，downloadBlob 必经此路径）
        await evaluate(send, `(() => {
            window.__downloadBlobs = []
            const orig = URL.createObjectURL
            URL.createObjectURL = function (blob) {
                try {
                    window.__downloadBlobs.push({ type: blob?.type || '', size: blob?.size || 0 })
                } catch {}
                return orig.call(URL, blob)
            }
        })()`)
        await evaluate(send, `(() => {
            const svgBtn = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'SVG')
            if (svgBtn) svgBtn.click()
        })()`)
        // export 是 async：renderClient + serialize → blob，给 5s
        await sleep(5000)
        // 把数组在 page side 序列化，避免 CDP 返回值 funky
        const dlJson = await evaluate(send, `JSON.stringify(window.__downloadBlobs || [])`)
        const dl = JSON.parse(dlJson || '[]')
        const svgBlob = dl.find((b) => /svg/.test(b.type || ''))
        record('P4.7b 点 SVG 触发 download (含 image/svg+xml blob > 1000 字节)', !!svgBlob && svgBlob.size > 1000, JSON.stringify(dl).slice(0, 200))

        // ─── P4.8 AIChat 标识符 ─────────────────────────────────
        const aiUi = await evaluate(send, `(() => {
            const txtarea = [...document.querySelectorAll('textarea')].find(t => /描述你想要的图/.test(t.placeholder || ''))
            return { hasTextarea: !!txtarea, placeholderHasShortcut: /Cmd\\/Ctrl\\+Enter/.test(txtarea?.placeholder || '') }
        })()`)
        record('P4.8 AIChat 增强 UI (输入框 + 快捷键提示)', aiUi?.hasTextarea && aiUi?.placeholderHasShortcut, JSON.stringify(aiUi))

        // console errors
        const errs = consoleLogs.filter((l) => l.level === 'error')
            .filter((l) => !/RSC payload for http.+\/assistant/.test(l.text))
            .filter((l) => !/preconnect/.test(l.text))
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
    const passed = results.filter((r) => r.ok).length
    console.log(`\n=== Phase 4 smoke 结果：${passed}/${results.length} ===`)
    fs.writeFileSync(path.join(outDir, 'phase4-smoke-result.json'), JSON.stringify(results, null, 2))
    process.exit(passed === results.length ? 0 : 1)
}

main().catch((e) => { console.error('FATAL', e); process.exit(2) })
