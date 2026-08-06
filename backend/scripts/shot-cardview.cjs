#!/usr/bin/env node
// 深缩放卡片视图截图：进到一个 intra-call 丰富的文件(client.go)楼内，看房间卡片 + 楼内调用连线
// 当前观感（对照设计图 图样式/ 评审用）。
const { withPage } = require('../.agents/skills/frontend-verify/verify.cjs')
const PID = '971fb8c1-fad7-4a8a-b181-33132db7f064'
const SHOTS = [
    { tag: 'client_go', file: 'pkg/graph/neo4j/client.go' },
    { tag: 'layout_types', file: 'pkg/graph/layout/types.go' },
    { tag: 'neo4j_writer', file: 'pkg/graph/neo4j/writer.go' },
]
withPage(async (page, ctx) => {
    const errors = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    await ctx.goto(`/codesets/${PID}/graph`, 3500)
    await page.waitForFunction(() => window.__csmap && window.__csmap.isStyleLoaded(), { timeout: 30000 })
    await new Promise((r) => setTimeout(r, 1200))
    for (const s of SHOTS) {
        const info = await page.evaluate(async (fileSub) => {
            const map = window.__csmap
            const idle = () => new Promise((r) => map.once('idle', r))
            // 只筛目标文件的 room 源要素（带 filter，避免序列化全量 11k 要素超时）。
            map.jumpTo({ center: [0, 0], zoom: 7 }); await idle()
            const flt = ['all', ['==', ['get', 'kind'], 'room'], ['in', fileSub, ['get', 'fileId']]]
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, n = 0
            for (const f of map.querySourceFeatures('map', { filter: flt })) {
                n++
                for (const ring of f.geometry.coordinates)
                    for (const pt of ring) {
                        if (pt[0] < minX) minX = pt[0]; if (pt[0] > maxX) maxX = pt[0]
                        if (pt[1] < minY) minY = pt[1]; if (pt[1] > maxY) maxY = pt[1]
                    }
            }
            if (!isFinite(minX)) return { err: 'no rooms for ' + fileSub, n }
            await new Promise((r) => { map.once('idle', r); map.fitBounds([[minX, minY], [maxX, maxY]], { padding: 50, duration: 0 }) })
            return {
                matched: n, zoom: map.getZoom().toFixed(1),
                rooms: map.queryRenderedFeatures(undefined, { layers: ['room-fill'] }).length,
                roomLabels: map.queryRenderedFeatures(undefined, { layers: ['room-label'] }).length,
                callEdges: map.queryRenderedFeatures(undefined, { layers: ['road-call'] }).length,
            }
        }, s.file)
        await new Promise((r) => setTimeout(r, 500))
        await page.screenshot({ path: `/tmp/cardview_${s.tag}.png` })
        console.log(`[${s.tag}] ${JSON.stringify(info)} shot=/tmp/cardview_${s.tag}.png`)
    }
    console.log('CONSOLE_ERRORS=' + errors.length)
}).catch((e) => { console.error('FATAL', e); process.exit(1) })
