#!/usr/bin/env node
// 紧凑焦点子图覆盖层症状级验证：点房间 → 覆盖层出现，量 SVG 卡片(rect)/连线(path)数 + 头部文本，
// 测 onPick(点邻居卡片再聚焦) + 关闭，截图，console error 门禁。
const { withPage } = require('../.agents/skills/frontend-verify/verify.cjs')
const PID = '971fb8c1-fad7-4a8a-b181-33132db7f064'
const NODES = [
    { tag: 'run局部', id: 'func:github.com/quboliu/code-scalpel/backend/scripts.run', c: [2.17347258, 3.20187112] },
    { tag: 'Tool接口', id: 'interface:github.com/quboliu/code-scalpel/backend/pkg/agent.Tool', c: [2.2732496, 5.362245939999999] },
    { tag: 'Analyze方法', id: 'method:github.com/quboliu/code-scalpel/backend/pkg/analyzer/javajdt.JdtAnalyzer.Analyze', c: [1.23783682, 3.34567256] },
]
const overlayInfo = () =>
    // 在页面里读覆盖层状态
    (() => {
        const ov = document.querySelector('[data-testid="focus-subgraph"]') ||
            [...document.querySelectorAll('div')].find((d) => [...d.querySelectorAll('button')].some((b) => (b.textContent || '').includes('关闭焦点')))
        if (!ov) return { present: false }
        const svg = ov.querySelector('svg')
        const cards = svg ? svg.querySelectorAll('rect[rx]').length : 0
        const edges = svg ? svg.querySelectorAll('path[marker-end]').length : 0
        const header = ov.querySelector('.font-semibold') ? ov.querySelector('.font-semibold').parentElement.textContent.replace(/\s+/g, ' ').trim() : ''
        return { present: true, cards, edges, header, src: ov.getAttribute('data-source'), inc: ov.getAttribute('data-incoming'), out: ov.getAttribute('data-outgoing') }
    })()

withPage(async (page, ctx) => {
    const errors = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push('PAGEERR: ' + e.message))
    await ctx.goto(`/codesets/${PID}/graph`, 3500)
    await page.waitForFunction(() => window.__csmap && window.__csmap.isStyleLoaded(), { timeout: 30000 })
    await new Promise((r) => setTimeout(r, 1200))
    for (const node of NODES) {
        const pix = await page.evaluate(async ({ id, c }) => {
            const map = window.__csmap
            const idle = () => new Promise((r) => map.once('idle', r))
            for (let z = 15; z <= 21; z += 1) {
                map.jumpTo({ center: c, zoom: z }); await idle()
                const hit = map.queryRenderedFeatures(undefined, { layers: ['room-fill'] }).find((f) => f.properties && f.properties.symbolId === id)
                if (hit) { const p = map.project(c); return { x: Math.round(p.x), y: Math.round(p.y) } }
            }
            return null
        }, node)
        if (!pix) { console.log(`[${node.tag}] room 未渲染，跳过`); continue }
        await page.mouse.click(pix.x, pix.y)
        await new Promise((r) => setTimeout(r, 900))
        const info = await page.evaluate(overlayInfo)
        console.log(`\n[${node.tag}] overlay=${info.present} cards=${info.cards} edges=${info.edges} src=${info.src} inc=${info.inc} out=${info.out}`)
        console.log(`  header="${info.header}"`)
        await page.screenshot({ path: `/tmp/focus_${node.tag.replace(/[^\w]/g, '_')}.png` })
        // 测 onPick：点第一张邻居卡片（非源），看覆盖层换源
        const picked = await page.evaluate(() => {
            const ov = document.querySelector('[data-testid="focus-subgraph"]')
            if (!ov) return null
            const before = ov.getAttribute('data-source')
            const cards = [...ov.querySelectorAll('svg g[style*="cursor: pointer"]')]
            if (!cards.length) return { before, clicked: false }
            cards[0].dispatchEvent(new MouseEvent('click', { bubbles: true }))
            return { before, clicked: true }
        })
        await new Promise((r) => setTimeout(r, 700))
        const after = await page.evaluate(() => document.querySelector('[data-testid="focus-subgraph"]')?.getAttribute('data-source'))
        console.log(`  onPick: ${picked && picked.clicked ? `${picked.before} → ${after}` : '(无邻居卡片可点)'}`)
        // 关闭
        await page.evaluate(() => {
            const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').includes('关闭焦点'))
            if (b) b.click()
        })
        await new Promise((r) => setTimeout(r, 400))
        const closed = await page.evaluate(() => !document.querySelector('[data-testid="focus-subgraph"]'))
        console.log(`  closed=${closed}`)
    }
    console.log(`\nCONSOLE_ERRORS=${errors.length}`)
    errors.slice(0, 8).forEach((e) => console.log('  ! ' + e))
}).catch((e) => { console.error('FATAL', e); process.exit(1) })
