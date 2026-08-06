#!/usr/bin/env node
const { withPage } = require('../../../.agents/skills/frontend-verify/verify.cjs')

const PID = process.env.CS_GRAPH_PID || '971fb8c1-fad7-4a8a-b181-33132db7f064'

function featureProps(f) {
    return f && f.properties ? f.properties : {}
}

withPage(async (page, ctx) => {
    await ctx.goto(`/codesets/${PID}/graph`, 3500)
    await page.waitForFunction(() => window.__csmap && window.__csmap.isStyleLoaded(), { timeout: 30000 })
    await ctx.sleep(1500)

    const candidate = await page.evaluate(async (pid) => {
        const token = localStorage.getItem('token')
        const res = await fetch(`http://localhost:8080/api/v1/projects/${pid}/graph/map/geojson`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!res.ok) throw new Error(`geojson HTTP ${res.status}`)
        const data = await res.json()
        const features = data.features || []
        const rel = features.find((f) => {
            const p = f.properties || {}
            return p.kind === 'relEdge' && Array.isArray(p.segmentIds) && p.segmentIds.length > 0
        })
        if (!rel) return null
        const rp = rel.properties || {}
        const sourceId = String(rp.source || '')
        const sym = features.find((f) => {
            const p = f.properties || {}
            return p.kind === 'symbol' && String(p.symbolId || '') === sourceId && f.geometry?.type === 'Point'
        })
        if (!sym) return null
        return {
            sourceId,
            targetId: String(rp.target || ''),
            relType: String(rp.relType || ''),
            segmentCount: rp.segmentIds.length,
            coord: sym.geometry.coordinates,
        }
    }, PID)
    if (!candidate) throw new Error('未找到带 segmentIds 的 relEdge/symbol 候选')

    const clicked = await page.evaluate(async (candidate) => {
        const map = window.__csmap
        const idle = () => new Promise((r) => map.once('idle', r))
        for (let z = 18; z <= 21; z += 1) {
            map.jumpTo({ center: candidate.coord, zoom: z })
            await idle()
            const p = map.project(candidate.coord)
            const box = [[p.x - 24, p.y - 24], [p.x + 24, p.y + 24]]
            const hit = map.queryRenderedFeatures(box, { layers: ['symbol'] })
                .find((f) => String(f.properties?.symbolId || '') === candidate.sourceId)
            if (hit) {
                const hp = hit.geometry?.type === 'Point' ? map.project(hit.geometry.coordinates) : p
                const rect = map.getCanvas().getBoundingClientRect()
                return {
                    x: Math.round(rect.left + hp.x),
                    y: Math.round(rect.top + hp.y),
                    zoom: z,
                    offsets: [[0, 0], [-10, 0], [10, 0], [0, -10], [0, 10], [-10, -10], [10, -10], [-10, 10], [10, 10]],
                }
            }
        }
        return null
    }, candidate)
    if (!clicked) throw new Error(`候选 symbol 未渲染：${candidate.sourceId}`)

    let result = null
    for (const [dx, dy] of clicked.offsets) {
        await page.mouse.click(clicked.x + dx, clicked.y + dy)
        await ctx.sleep(700)
        result = await page.evaluate(([dx, dy]) => {
            const map = window.__csmap
            const count = (layer) => {
                try { return map.queryRenderedFeatures(undefined, { layers: [layer] }).length } catch { return -1 }
            }
            const panel = document.querySelector('[data-testid="graph-info-panel"]')
            return {
                focusEdges: count('focus-edge-line'),
                roadHighlight: count('road-bundle-highlight'),
                roadHighlightArrow: count('road-bundle-highlight-arrow'),
                panel: !!panel,
                panelKind: panel ? panel.getAttribute('data-kind') : '',
                panelText: panel ? panel.textContent.replace(/\s+/g, ' ').slice(0, 500) : '',
                roadFilter: map.getFilter('road-bundle-highlight'),
                clickOffset: [dx, dy],
            }
        }, [dx, dy])
        if (result.panelKind === 'symbol') break
        await page.keyboard.press('Escape')
        await ctx.sleep(100)
    }

    await page.screenshot({ path: '/tmp/road-highlight.png', fullPage: false })
    console.log(JSON.stringify({ candidate, clicked, result }, null, 2))

    if (result.focusEdges !== 0) throw new Error(`focus-edge-line 仍有渲染：${result.focusEdges}`)
    if (result.roadHighlight <= 0) throw new Error('road-bundle-highlight 没有渲染')
    if (!result.panel) throw new Error('关系信息框未出现')
    if (result.panelKind !== 'symbol') throw new Error(`点击未进入符号信息框：${result.panelKind || 'none'}`)
    if (!result.panelText.includes('道路段')) throw new Error('信息框未显示道路段摘要')
})
