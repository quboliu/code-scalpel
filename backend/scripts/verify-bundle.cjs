#!/usr/bin/env node
// 楼内边捆绑（街道网格路由）症状级验证：导航到 neo4j/client.go（93 房间/236 段/maxflow18），
// 深缩放到房间层，量 road-bundle-intra / room-fill 渲染数 + 截多张图对照 `图样式/`，console error 门禁。
const { withPage } = require('../.agents/skills/frontend-verify/verify.cjs')
const PID = '971fb8c1-fad7-4a8a-b181-33132db7f064'
// graph/neo4j 包区域中心 + bbox（包模式 repackageLayout 后坐标：center(5.88688,8.22267) wh(2.34,3.55)）。
const TARGET = { name: 'graph/neo4j', c: [5.88688, 8.22267] }
const BBOX = [[5.88688 - 1.17, 8.22267 - 1.78], [5.88688 + 1.17, 8.22267 + 1.78]]

withPage(async (page, ctx) => {
    const errors = []
    const warns = [] // MapLibre 表达式非法常走 warn 而非 error（静默渲染失败的盲点，见 stub case 套 zoom 事故）
    page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
        else if (m.type() === 'warning') warns.push(m.text())
    })
    page.on('pageerror', (e) => errors.push('PAGEERR: ' + e.message))
    await ctx.goto(`/codesets/${PID}/graph`, 3500)
    await page.waitForFunction(() => window.__csmap && window.__csmap.isStyleLoaded(), { timeout: 30000 })
    await new Promise((r) => setTimeout(r, 1500))

    // 报告 worldZoom（style 按 wz 设各层 minzoom）。
    const wz = await page.evaluate(() => window.__csmap.getZoom())
    console.log(`初始 worldZoom≈${wz.toFixed(2)}`)

    // 缩放扫描：找 bundle/room 渲染最佳层级（包模式世界尺度变大，深档才到房间层）。
    const sweep = await page.evaluate(async ({ c }) => {
        const map = window.__csmap
        const idle = () => new Promise((r) => map.once('idle', r))
        const out = []
        for (let z = 11; z <= 18; z += 0.5) {
            map.jumpTo({ center: c, zoom: z }); await idle()
            const cnt = (layer) => {
                try { return map.queryRenderedFeatures(undefined, { layers: [layer] }).length } catch { return -1 }
            }
            out.push({
                z,
                bundle: cnt('road-bundle-intra'),
                bundleArrow: cnt('road-bundle-intra-arrow'),
                room: cnt('room-fill'),
                roomLabel: cnt('room-label'),
            })
        }
        return out
    }, TARGET)
    console.log('zoom 扫描 (bundle/arrow/room/label):')
    sweep.forEach((s) => console.log(`  z=${s.z}: bundle=${s.bundle} arrow=${s.bundleArrow} room=${s.room} label=${s.roomLabel}`))

    // 选房间渲染最多的档作主图（尺度无关）。
    const best = sweep.reduce((a, b) => (b.room > a.room ? b : a), sweep[0])
    console.log(`房间最佳档 z=${best.z}: room=${best.room} intra=${best.bundle} label=${best.roomLabel}`)
    for (const dz of [0, 1.5, 3]) {
        const z = Math.min(best.z + dz, 18)
        await page.evaluate(async ({ c, z }) => {
            const map = window.__csmap
            map.jumpTo({ center: c, zoom: z })
            await new Promise((r) => map.once('idle', r))
        }, { c: TARGET.c, z })
        await new Promise((r) => setTimeout(r, 700))
        await page.screenshot({ path: `/tmp/bundle_detail_+${dz}.png` })
        console.log(`截图 /tmp/bundle_detail_+${dz}.png (z=${z})`)
    }
    // 包全景：fitBounds 看整包街道网（可能落在文件层，截图作上下文）。
    await page.evaluate(async ({ bbox }) => {
        const map = window.__csmap
        map.fitBounds(bbox, { padding: 60, duration: 0 })
        await new Promise((r) => map.once('idle', r))
    }, { bbox: BBOX })
    await new Promise((r) => setTimeout(r, 800))
    await page.screenshot({ path: `/tmp/bundle_whole_client.png` })
    console.log('截图 /tmp/bundle_whole_client.png')

    console.log(`\nCONSOLE_ERRORS=${errors.length} CONSOLE_WARNS=${warns.length}`)
    errors.slice(0, 10).forEach((e) => console.log('  ! ' + e))
    warns.slice(0, 6).forEach((w) => console.log('  ~ ' + w))
    // fail-closed（尺度无关：取缩放扫描峰值，因包模式 fitBounds 可能落在房间层之上）。
    const maxBundle = Math.max(...sweep.map((s) => s.bundle), 0)
    const maxLabel = Math.max(...sweep.map((s) => s.roomLabel), 0)
    if (maxBundle <= 0) {
        console.error(`FAIL: road-bundle-intra 全缩放档渲染 0（数据在 geojson）→ 静默渲染失败（多半 paint 表达式非法）`)
        process.exit(2)
    }
    if (maxLabel <= 0) {
        console.error(`FAIL: room-label 全缩放档渲染 0（text-field format 表达式可能非法 → 静默零渲染）`)
        process.exit(3)
    }
    console.log(`OK: bundle 峰值 ${maxBundle}；room-label 峰值 ${maxLabel}`)
}).catch((e) => { console.error('FATAL', e); process.exit(1) })
