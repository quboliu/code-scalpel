// Draw 单引擎端到端 smoke 测试模板 —— 使用 Chrome DevTools Protocol 控制 headless Chromium。
//
// 前置：
//   1) 在仓库根执行 scripts/compose.sh -f backend/deployments/docker-compose.yml up -d postgres neo4j minio
//   2) cd cmd/server && go run .      # 后端 api server 监听 :8080
//   3) cd web/app && npm run dev      # 前端开发服务器监听 :3000
//   4) chromium / google-chrome --remote-debugging-port=9222 --headless --disable-gpu
//   5) 环境变量：DEMO_LOGIN_EMAIL / DEMO_LOGIN_PASSWORD 用于自动登录（如适用）
//
// 用法： node scripts/draw-v3-smoke.mjs
//
// 验收项（对应 docs/change/202605172145-draw-v3-agent-redesign/03-design.md §11）：
//   V1 三栏拖拽 / 折叠 / 全屏
//   V2 DrawAgent 工具调用（暂时只能验证 mention → tool_use 事件）
//   @ 引用解析（diagram 真接，其余 stub）
//   V4 内容路检索（builtin 6 模板 → "我要画状态机" 命中）
//   V5 风格路检索（取 1 模板做 styleRef）
//   V6 worker 闲时索引（注入 N 模板 → 等 indexer 跑过 → 看 auto tags 出现）
//   V7 回退 V2 / Legacy
//   V8 凭证安全（grep 整个 PR 树）
//   V9 许可证合规（THIRD_PARTY_NOTICES.md 检查）
//
// 此脚本为模板：核心断言已写出框架，浏览器自动化部分需要根据实际登录 / 渲染调整。
// 不强求一次跑通所有项 —— 每个 case 失败只标 FAIL 并继续。

import CDP from 'chrome-remote-interface' // npm install chrome-remote-interface

const BASE_URL = process.env.SMOKE_BASE_URL ?? 'http://localhost:3000'
const API_BASE = process.env.SMOKE_API_BASE ?? 'http://localhost:8080'

let pass = 0
let fail = 0
const cases = []

function record(name, ok, detail = '') {
    cases.push({ name, ok, detail })
    if (ok) pass++
    else fail++
    console.log(`  ${ok ? '✅' : '❌'} ${name}${detail ? `  ${detail}` : ''}`)
}

async function main() {
    console.log('## Draw smoke')

    await verifyDiagramsetsAPI()
    await verifyChatAPI()
    await verifyDrawPage()

    console.log(`\nSummary: ${pass} pass · ${fail} fail · ${cases.length} total`)
    process.exit(fail === 0 ? 0 : 1)
}

// ---- V4 / V5 / V6 -----------------------------------------------------------

async function verifyDiagramsetsAPI() {
    console.log('\n## Diagram Sets API')

    // V0 health
    try {
        const r = await fetch(`${API_BASE}/health`)
        record('GET /health 200', r.ok)
    } catch (e) {
        record('GET /health reachable', false, e.message)
        return
    }

    // V4 content path (heuristic-only fallback if no embedder)
    try {
        const r = await fetch(`${API_BASE}/api/v1/diagrams?q=%E6%B5%81%E7%A8%8B`, {
            credentials: 'include',
        })
        const j = await r.json()
        record('list with q=流程 returns ≥1 item', Array.isArray(j.items) && j.items.length > 0)
    } catch (e) {
        record('list with q=流程', false, e.message)
    }

    // V6 auto-tagging presence — list builtin and check at least one has an auto tag
    try {
        const r = await fetch(`${API_BASE}/api/v1/diagrams?source_kind=builtin&page_size=20`, {
            credentials: 'include',
        })
        const j = await r.json()
        const hasAuto = (j.items ?? []).some((d) =>
            (d.tags ?? []).some((t) => t.namespace === 'auto'),
        )
        record('≥1 builtin has auto tags（说明 indexer 跑过）', hasAuto)
    } catch (e) {
        record('list builtin for auto tag check', false, e.message)
    }

    // V5 style search by ref
    try {
        const list = await (
            await fetch(`${API_BASE}/api/v1/diagrams?source_kind=builtin&page_size=1`, {
                credentials: 'include',
            })
        ).json()
        const ref = list.items?.[0]?.id
        if (!ref) {
            record('style search by ref', false, '没有 builtin 做 ref')
        } else {
            const r = await fetch(`${API_BASE}/api/v1/diagrams/search`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ intent: 'similar', style_ref_id: ref, top_k: 5 }),
            })
            const j = await r.json()
            record('search style_ref_id returns matches', Array.isArray(j.matches))
        }
    } catch (e) {
        record('style search', false, e.message)
    }
}

// ---- chat ----------------------------------------------------------------

async function verifyChatAPI() {
    console.log('\n## Draw Chat SSE')

    try {
        const r = await fetch(`${API_BASE}/api/v1/draw-agent/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                engine: 'mermaid',
                message: '画一个简单的登录流程',
                source: '',
            }),
        })
        if (!r.ok || !r.body) {
            record('POST /draw-agent/chat opens SSE', false, `HTTP ${r.status}`)
            return
        }
        const reader = r.body.getReader()
        const decoder = new TextDecoder()
        const eventTypes = new Set()
        let buf = ''
        let timeoutId
        const deadline = new Promise((_, rej) => {
            timeoutId = setTimeout(() => rej(new Error('SSE 60s timeout')), 60000)
        })
        const stream = (async () => {
            while (true) {
                const { value, done } = await reader.read()
                if (done) break
                buf += decoder.decode(value, { stream: true })
                let idx
                while ((idx = buf.indexOf('\n\n')) >= 0) {
                    const frame = buf.slice(0, idx)
                    buf = buf.slice(idx + 2)
                    const m = frame.match(/^event: (\S+)/m)
                    if (m) eventTypes.add(m[1])
                }
            }
        })()
        await Promise.race([stream, deadline])
        clearTimeout(timeoutId)
        record('SSE 帧含 chat.delta 或 source.delta', eventTypes.has('chat.delta') || eventTypes.has('source.delta'))
        record('SSE 帧含 done', eventTypes.has('done'))
    } catch (e) {
        record('POST /draw-agent/chat', false, e.message)
    }
}

// ---- V1 / V7 ----------------------------------------------------------------

async function verifyDrawPage() {
    console.log('\n## /draw 页面（浏览器）')
    let client
    try {
        client = await CDP({ host: 'localhost', port: 9222 })
    } catch (e) {
        record('连接 Chromium :9222', false, e.message + '（确保 chromium --remote-debugging-port=9222 在跑）')
        return
    }
    const { Page, Runtime } = client
    try {
        await Page.enable()
        // 新单引擎入口：/draw 应渲染出 Draw shell
        await Page.navigate({ url: `${BASE_URL}/draw` })
        await Page.loadEventFired()
        const drawOK = await Runtime.evaluate({ expression: "document.body.innerText.length > 100" })
        record('/draw 单引擎入口渲染', !!drawOK.result.value)

        // 旧 ?engine= 入口应硬 404（不重定向、不软降级）
        for (const ng of ['v2', 'v3', 'legacy']) {
            const resp = await Page.navigate({ url: `${BASE_URL}/draw?engine=${ng}` })
            await Page.loadEventFired()
            const txt = await Runtime.evaluate({ expression: 'document.body.innerText.slice(0, 200)' })
            const looks404 = /404|not.?found/i.test(String(txt.result.value || ''))
            record(`/draw?engine=${ng} 旧入口 404`, looks404, looks404 ? '' : '页面未呈现 404 字样')
        }
    } catch (e) {
        record('浏览器自动化', false, e.message)
    } finally {
        await client.close()
    }
}

main().catch((e) => {
    console.error(e)
    process.exit(2)
})
