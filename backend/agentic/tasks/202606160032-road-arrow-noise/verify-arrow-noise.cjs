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
        const rel = features.find((f) => {
            const p = f.properties || {}
            return p.kind === 'relEdge' && Array.isArray(p.segmentIds) && p.segmentIds.length > 0
        })
        if (!rel) return null
        const sourceId = String(rel.properties?.source || '')
        const sym = features.find((f) => {
            const p = f.properties || {}
            return p.kind === 'symbol' && String(p.symbolId || '') === sourceId && f.geometry?.type === 'Point'
        })
        if (!sym) return null
        return { sourceId, coord: sym.geometry.coordinates }
    }, PID)
    if (!candidate) throw new Error('未找到可点击的关系符号')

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
                return { x: Math.round(rect.left + hp.x), y: Math.round(rect.top + hp.y), zoom: z }
            }
        }
        return null
    }, candidate)
    if (!clicked) throw new Error(`候选 symbol 未渲染：${candidate.sourceId}`)

    await page.mouse.click(clicked.x, clicked.y)
    await ctx.sleep(1000)

    const result = await page.evaluate(() => {
        const map = window.__csmap
        const count = (layer) => {
            try { return map.queryRenderedFeatures(undefined, { layers: [layer] }).length } catch { return -1 }
        }
        const textSize = map.getLayoutProperty('road-bundle-highlight-arrow', 'text-size')
        return {
            focusEdges: count('focus-edge-line'),
            roadHighlight: count('road-bundle-highlight'),
            roadHighlightArrow: count('road-bundle-highlight-arrow'),
            arrowText: map.getLayoutProperty('road-bundle-highlight-arrow', 'text-field'),
            arrowSpacing: map.getLayoutProperty('road-bundle-highlight-arrow', 'symbol-spacing'),
            arrowAllowOverlap: map.getLayoutProperty('road-bundle-highlight-arrow', 'text-allow-overlap'),
            arrowTextSize: textSize,
            arrowHaloWidth: map.getPaintProperty('road-bundle-highlight-arrow', 'text-halo-width'),
            arrowOpacity: map.getPaintProperty('road-bundle-highlight-arrow', 'text-opacity'),
        }
    })

    await page.screenshot({ path: '/tmp/road-arrow-noise.png', fullPage: false })
    console.log(JSON.stringify({ candidate, clicked, result }, null, 2))

    if (result.focusEdges !== 0) throw new Error(`focus-edge-line 仍有渲染：${result.focusEdges}`)
    if (result.roadHighlight <= 0) throw new Error('road-bundle-highlight 没有渲染')
    if (result.arrowText !== '→') throw new Error(`高亮箭头仍不是轻量箭头：${result.arrowText}`)
    if (Number(result.arrowSpacing) < 300) throw new Error(`高亮箭头间距过密：${result.arrowSpacing}`)
    if (result.arrowAllowOverlap !== false) throw new Error('高亮箭头仍允许重叠')
})
