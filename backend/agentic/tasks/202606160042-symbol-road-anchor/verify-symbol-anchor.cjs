#!/usr/bin/env node
const { withPage } = require('../../../.agents/skills/frontend-verify/verify.cjs')

const PID = process.env.CS_GRAPH_PID || '971fb8c1-fad7-4a8a-b181-33132db7f064'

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
        const symbols = new Map(features
            .filter((f) => f.properties?.kind === 'symbol')
            .map((f) => [String(f.properties.symbolId || ''), f]))
        const rel = features.find((f) => {
            const p = f.properties || {}
            const src = symbols.get(String(p.source || ''))
            const dst = symbols.get(String(p.target || ''))
            return p.kind === 'relEdge'
                && p.relType === 'RETURNS'
                && src?.properties?.name === 'Analyze'
                && dst?.properties?.name === 'AnalysisResult'
                && Array.isArray(p.segmentIds)
                && p.segmentIds.length > 0
        })
        if (!rel) return null
        const src = symbols.get(String(rel.properties.source || ''))
        const dst = symbols.get(String(rel.properties.target || ''))
        return {
            sourceId: String(rel.properties.source || ''),
            targetId: String(rel.properties.target || ''),
            sourceCoord: src.geometry.coordinates,
            targetCoord: dst.geometry.coordinates,
        }
    }, PID)
    if (!candidate) throw new Error('未找到 Analyze -> AnalysisResult RETURNS 候选')

    const clicked = await page.evaluate(async (candidate) => {
        const map = window.__csmap
        const idle = () => new Promise((r) => map.once('idle', r))
        for (let z = 18; z <= 21; z += 1) {
            map.jumpTo({ center: candidate.sourceCoord, zoom: z })
            await idle()
            const p = map.project(candidate.sourceCoord)
            const box = [[p.x - 28, p.y - 28], [p.x + 28, p.y + 28]]
            const hit = map.queryRenderedFeatures(box, { layers: ['symbol'] })
                .find((f) => String(f.properties?.symbolId || '') === candidate.sourceId)
            if (hit) {
                const hp = hit.geometry?.type === 'Point' ? map.project(hit.geometry.coordinates) : p
                const rect = map.getCanvas().getBoundingClientRect()
                return { x: Math.round(rect.left + hp.x), y: Math.round(rect.top + hp.y) }
            }
        }
        return null
    }, candidate)
    if (!clicked) throw new Error(`候选 Analyze symbol 未渲染：${candidate.sourceId}`)

    await page.mouse.click(clicked.x, clicked.y)
    await ctx.sleep(1000)

    const result = await page.evaluate((candidate) => {
        const map = window.__csmap
        const idle = () => new Promise((r) => map.once('idle', r))
        return (async () => {
            map.fitBounds([candidate.sourceCoord, candidate.targetCoord], { padding: 180, duration: 0, maxZoom: 14 })
            await idle()
            const p = map.project(candidate.targetCoord)
            const box = [[p.x - 36, p.y - 36], [p.x + 36, p.y + 36]]
            const layerCount = (layer) => {
                try { return map.queryRenderedFeatures(undefined, { layers: [layer] }).length } catch { return -1 }
            }
            const nearCount = (layer) => {
                try { return map.queryRenderedFeatures(box, { layers: [layer] }).length } catch { return -1 }
            }
            return {
                focusEdges: layerCount('focus-edge-line'),
                roadHighlight: layerCount('road-bundle-highlight'),
                targetFocusIconNear: nearCount('symbol-focus-icon'),
                targetRoadNear: nearCount('road-bundle-highlight'),
                panelKind: document.querySelector('[data-testid="graph-info-panel"]')?.getAttribute('data-kind') || '',
            }
        })()
    }, candidate)
    await page.screenshot({ path: '/tmp/symbol-anchor.png', fullPage: false })
    console.log(JSON.stringify({ candidate, clicked, result }, null, 2))

    if (result.focusEdges !== 0) throw new Error(`focus-edge-line 仍有渲染：${result.focusEdges}`)
    if (result.roadHighlight <= 0) throw new Error('RoadSegment 高亮没有渲染')
    if (result.targetFocusIconNear <= 0) throw new Error('目标 AnalysisResult 徽章附近没有 focus icon')
    if (result.targetRoadNear <= 0) throw new Error('目标 AnalysisResult 附近没有高亮 RoadSegment')
    if (result.panelKind !== 'symbol') throw new Error(`信息框不是 symbol：${result.panelKind}`)
})
