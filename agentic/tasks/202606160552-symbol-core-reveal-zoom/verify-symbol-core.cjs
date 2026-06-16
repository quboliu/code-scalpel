const path = require('path')

const { withPage } = require(path.resolve(__dirname, '../../../.agents/skills/frontend-verify/verify.cjs'))

const PROJECT_ID = '971fb8c1-fad7-4a8a-b181-33132db7f064'
const TARGETS = [
    {
        name: 'ContextAssembler',
        id: 'struct:github.com/quboliu/code-scalpel/backend/pkg/rag.ContextAssembler',
        coord: [-2.9783795, 1.9823548],
        revealZoom: 8,
        minSymbolZoom: 8,
    },
    {
        name: 'NewContextAssembler',
        id: 'func:github.com/quboliu/code-scalpel/backend/pkg/rag.NewContextAssembler',
        coord: [-2.8962573, 1.7791697],
        revealZoom: 8,
        minSymbolZoom: 8,
    },
    {
        name: 'RunAnalyze',
        id: 'method:github.com/quboliu/code-scalpel/backend/pkg/agent.Engine.RunAnalyze',
        coord: [5.3310782, 3.3038753],
        revealZoom: 20.14,
        minSymbolZoom: 8,
    },
]

withPage(async (page, ctx) => {
    await ctx.goto(`/codesets/${PROJECT_ID}/graph`, 3500)
    await page.waitForFunction(() => {
        const map = window.__csmap
        return map && map.isStyleLoaded && map.isStyleLoaded() && map.getLayer && map.getLayer('symbol-core')
    }, { timeout: 30000 })
    await ctx.sleep(1000)

    const result = await page.evaluate(async ({ targets }) => {
        const map = window.__csmap
        const waitIdle = () => new Promise((resolve) => {
            if (!map || !map.once) return resolve()
            map.once('idle', resolve)
        })
        const core = map.getLayer('symbol-core')
        const label = map.getLayer('symbol-label')
        const old = map.getLayer('symbol')
        const layerMinZoom = Number(core?.minzoom ?? 0)
        const coreLayout = {
            iconAllowOverlap: map.getLayoutProperty('symbol-core', 'icon-allow-overlap'),
            iconIgnorePlacement: map.getLayoutProperty('symbol-core', 'icon-ignore-placement'),
            textField: map.getLayoutProperty('symbol-core', 'text-field'),
        }
        const labelLayout = {
            textField: map.getLayoutProperty('symbol-label', 'text-field'),
            iconImage: map.getLayoutProperty('symbol-label', 'icon-image'),
        }
        const rows = []
        for (const target of targets) {
            // MapLibre filter 中的 ['zoom'] 按整数 zoom 阶段评估；真实首次出现层级是属性门槛的 ceil。
            const threshold = Math.max(layerMinZoom, target.revealZoom, target.minSymbolZoom)
            const start = Math.min(22, Math.ceil(threshold) + 0.25)
            const zooms = [start, Math.max(start + 0.75, 10), 12, 16, 20, 22]
                .filter((z) => z >= start && z <= 22)
                .map((z) => Math.min(22, Number(z.toFixed(2))))
            const uniqZooms = Array.from(new Set(zooms))
            for (const zoom of uniqZooms) {
                map.jumpTo({ center: target.coord, zoom })
                await waitIdle()
                await new Promise((resolve) => setTimeout(resolve, 250))
                const p = map.project(target.coord)
                const box = [[p.x - 28, p.y - 28], [p.x + 28, p.y + 28]]
                const coreHits = map.queryRenderedFeatures(box, { layers: ['symbol-core'] })
                    .filter((f) => String(f.properties?.symbolId ?? '') === target.id)
                const labelHits = map.queryRenderedFeatures(box, { layers: ['symbol-label'] })
                    .filter((f) => String(f.properties?.symbolId ?? '') === target.id)
                rows.push({ name: target.name, zoom, coreHits: coreHits.length, labelHits: labelHits.length })
            }
        }
        return {
            hasCore: Boolean(core),
            hasLabel: Boolean(label),
            hasOldSymbol: Boolean(old),
            layerMinZoom,
            coreLayout,
            labelLayout,
            rows,
        }
    }, { targets: TARGETS })

    await ctx.shot('/tmp/code-scalpel-symbol-core-monotonic.png')
    console.log('SYMBOL_CORE_VERIFY:', JSON.stringify(result, null, 2))

    if (!result.hasCore || !result.hasLabel || result.hasOldSymbol) {
        throw new Error('symbol layer contract failed')
    }
    if (result.coreLayout.iconAllowOverlap !== true || result.coreLayout.iconIgnorePlacement !== true || result.coreLayout.textField !== undefined) {
        throw new Error('symbol-core collision contract failed')
    }
    const missing = result.rows.filter((row) => row.coreHits < 1)
    if (missing.length > 0) {
        throw new Error(`symbol-core monotonic query failed: ${JSON.stringify(missing)}`)
    }

    const clickTarget = TARGETS[0]
    const clickPoint = await page.evaluate(async ({ target }) => {
        const map = window.__csmap
        const waitIdle = () => new Promise((resolve) => map.once('idle', resolve))
        map.jumpTo({ center: target.coord, zoom: 12 })
        await waitIdle()
        await new Promise((resolve) => setTimeout(resolve, 250))
        const p = map.project(target.coord)
        const rect = map.getCanvas().getBoundingClientRect()
        return { x: rect.left + p.x, y: rect.top + p.y }
    }, { target: clickTarget })
    await page.mouse.click(clickPoint.x, clickPoint.y)
    await page.waitForSelector('[data-testid="graph-info-panel"][data-kind="symbol"]', { timeout: 10000 })
    const clickState = await page.evaluate(() => {
        const panel = document.querySelector('[data-testid="graph-info-panel"][data-kind="symbol"]')
        const map = window.__csmap
        return {
            panelText: (panel?.textContent || '').slice(0, 500),
            focusRingFilter: map.getFilter('symbol-focus-ring'),
        }
    })
    console.log('SYMBOL_CORE_CLICK:', JSON.stringify(clickState, null, 2))
    if (!clickState.panelText.includes(clickTarget.name)) {
        throw new Error(`symbol-core click did not open symbol panel for ${clickTarget.name}`)
    }
})
