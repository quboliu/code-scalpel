#!/usr/bin/env node
// 多类关系边渲染 —— 症状级 live 验证：点击 Tool 接口(55 implementers)与 Analyze 方法，
// 量 focus 边数 + popup 文本 + console error，并截图。复用 frontend-verify 的 withPage/login。
const { withPage } = require('../.agents/skills/frontend-verify/verify.cjs')

const PID = '971fb8c1-fad7-4a8a-b181-33132db7f064'
const NODES = [
    { tag: 'Tool接口', id: 'interface:github.com/quboliu/code-scalpel/backend/pkg/agent.Tool', c: [2.2732496, 5.362245939999999] },
    { tag: 'Analyze方法', id: 'method:github.com/quboliu/code-scalpel/backend/pkg/analyzer/javajdt.JdtAnalyzer.Analyze', c: [1.23783682, 3.34567256] },
]

async function focusAndShoot(page, node) {
    // 在地图里定位目标房间 → jumpTo → 升 zoom 直到 room-fill 渲出 → 取像素 → 真点击。
    const res = await page.evaluate(async ({ id, c }) => {
        const map = window.__csmap
        if (!map) return { err: 'no __csmap' }
        const idle = () => new Promise((r) => map.once('idle', r))
        let zoom = 15
        let pix = null
        for (; zoom <= 21; zoom += 1) {
            map.jumpTo({ center: c, zoom })
            await idle()
            const feats = map.queryRenderedFeatures(undefined, { layers: ['room-fill'] })
            const hit = feats.find((f) => f.properties && f.properties.symbolId === id)
            if (hit) {
                const p = map.project(c)
                pix = { x: Math.round(p.x), y: Math.round(p.y) }
                break
            }
        }
        return { pix, zoom, roomsAtZoom: map.queryRenderedFeatures(undefined, { layers: ['room-fill'] }).length }
    }, node)
    if (!res.pix) return { ...res, focusEdges: 0, popup: '(room 未渲染)', clicked: false }
    await page.mouse.click(res.pix.x, res.pix.y)
    await new Promise((r) => setTimeout(r, 700))
    // 点完把视野 fit 到整个聚焦邻域（所有 focus 边的范围），让关系全可见——出好截图。
    await page.evaluate(async () => {
        const map = window.__csmap
        const flt = map.getFilter('road-call-focus')
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
        const walk = (co) => {
            if (typeof co[0] === 'number') {
                if (co[0] < minX) minX = co[0]; if (co[0] > maxX) maxX = co[0]
                if (co[1] < minY) minY = co[1]; if (co[1] > maxY) maxY = co[1]
            } else co.forEach(walk)
        }
        try {
            for (const f of map.querySourceFeatures('map', { filter: flt })) walk(f.geometry.coordinates)
        } catch (e) {}
        if (isFinite(minX) && maxX > minX) {
            await new Promise((r) => {
                map.once('idle', r)
                map.fitBounds([[minX, minY], [maxX, maxY]], { padding: 80, duration: 0, maxZoom: 17 })
            })
        }
    })
    await new Promise((r) => setTimeout(r, 700))
    const after = await page.evaluate(() => {
        const map = window.__csmap
        const fe = map.queryRenderedFeatures(undefined, { layers: ['road-call-focus'] }).length
        // focus 边按 relType 统计（用 setFilter 后的源要素）
        const flt = map.getFilter('road-call-focus')
        let byType = {}
        try {
            for (const f of map.querySourceFeatures('map', { filter: flt })) {
                const rt = f.properties && f.properties.relType
                if (rt) byType[rt] = (byType[rt] || 0) + 1
            }
        } catch (e) {}
        const pop = document.querySelector('.maplibregl-popup-content')
        return { focusEdges: fe, byType, popup: pop ? pop.innerText.replace(/\s+/g, ' ').trim() : '(无 popup)' }
    })
    return { ...res, ...after, clicked: true }
}

withPage(async (page, ctx) => {
    const errors = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push('PAGEERR: ' + e.message))
    await ctx.goto(`/codesets/${PID}/graph`, 3500)
    await page.waitForFunction(() => window.__csmap && window.__csmap.isStyleLoaded(), { timeout: 30000 })
    await new Promise((r) => setTimeout(r, 1500))
    for (const node of NODES) {
        const r = await focusAndShoot(page, node)
        console.log(`\n[${node.tag}] zoom=${r.zoom} roomsRendered=${r.roomsAtZoom} clicked=${r.clicked}`)
        console.log(`  focusEdges(rendered)=${r.focusEdges}  byType=${JSON.stringify(r.byType || {})}`)
        console.log(`  popup="${r.popup}"`)
        const safe = node.tag.replace(/[^\w]/g, '_')
        await page.screenshot({ path: `/tmp/multiedge_${safe}.png` })
        console.log(`  shot=/tmp/multiedge_${safe}.png`)
    }
    console.log(`\nCONSOLE_ERRORS=${errors.length}`)
    errors.slice(0, 8).forEach((e) => console.log('  ! ' + e))
}).catch((e) => { console.error('FATAL', e); process.exit(1) })
