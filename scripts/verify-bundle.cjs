#!/usr/bin/env node
// 楼内边捆绑（街道网格路由）症状级验证：导航到 neo4j/client.go（93 房间/236 段/maxflow18），
// 深缩放到房间层，量 road-bundle-intra / room-fill 渲染数 + 截多张图对照 `图样式/`，console error 门禁。
const { withPage } = require('../.agents/skills/frontend-verify/verify.cjs')
const PID = '971fb8c1-fad7-4a8a-b181-33132db7f064'
// neo4j/client.go 楼中心 + bbox（lng/lat，来自 geojson building 几何：center(1.05622,-2.04492) wh(0.637,0.400)）。
const TARGET = { name: 'neo4j/client.go', c: [1.05622, -2.04492] }
const BBOX = [[1.05622 - 0.318, -2.04492 - 0.20], [1.05622 + 0.318, -2.04492 + 0.20]]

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

    // 缩放扫描：找 bundle/room 渲染最佳层级（client.go 楼 ~0.637° 宽，z≈11 满屏）。
    const sweep = await page.evaluate(async ({ c }) => {
        const map = window.__csmap
        const idle = () => new Promise((r) => map.once('idle', r))
        const out = []
        for (let z = 10; z <= 15; z += 0.5) {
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

    // 主图：fitBounds 到整栋 client.go（看全楼街道网 + 卡片）。
    await page.evaluate(async ({ bbox }) => {
        const map = window.__csmap
        map.fitBounds(bbox, { padding: 60, duration: 0 })
        await new Promise((r) => map.once('idle', r))
    }, { bbox: BBOX })
    await new Promise((r) => setTimeout(r, 800))
    const fitZoom = await page.evaluate(() => window.__csmap.getZoom())
    const fitCnt = await page.evaluate(() => {
        const map = window.__csmap
        const cnt = (l) => { try { return map.queryRenderedFeatures(undefined, { layers: [l] }).length } catch { return -1 } }
        return { bundle: cnt('road-bundle-intra'), arrow: cnt('road-bundle-intra-arrow'), cross: cnt('road-bundle-cross'), room: cnt('room-fill'), label: cnt('room-label') }
    })
    console.log(`fitBounds 全楼 z≈${fitZoom.toFixed(2)}: intra=${fitCnt.bundle} arrow=${fitCnt.arrow} cross=${fitCnt.cross} room=${fitCnt.room} label=${fitCnt.label}`)
    await page.screenshot({ path: `/tmp/bundle_whole_client.png` })
    console.log('截图 /tmp/bundle_whole_client.png')

    // 细节图：在全楼基础上再放大一档看走廊捆绑。
    for (const dz of [1.0, 2.0]) {
        await page.evaluate(async ({ z }) => {
            const map = window.__csmap
            map.easeTo({ zoom: map.getZoom() + z, duration: 0 })
            await new Promise((r) => map.once('idle', r))
        }, { z: dz })
        await new Promise((r) => setTimeout(r, 700))
        await page.screenshot({ path: `/tmp/bundle_detail_+${dz}.png` })
        console.log(`截图 /tmp/bundle_detail_+${dz}.png`)
    }

    console.log(`\nCONSOLE_ERRORS=${errors.length} CONSOLE_WARNS=${warns.length}`)
    errors.slice(0, 10).forEach((e) => console.log('  ! ' + e))
    warns.slice(0, 6).forEach((w) => console.log('  ~ ' + w))
    // fail-closed：bundle 在全楼必须渲染（症状级，量不靠看），否则视为静默渲染失败。
    if (fitCnt.bundle <= 0) {
        console.error(`FAIL: 全楼 road-bundle-intra 渲染 0 段（数据 5100 段在 geojson）→ 静默渲染失败（多半是 paint 表达式非法）`)
        process.exit(2)
    }
    // fail-closed：room-label 在缩放扫描里必须至少某档渲染非空（防 text-field format 表达式静默零渲染——已踩坑）。
    const maxLabel = Math.max(...sweep.map((s) => s.roomLabel), 0)
    if (maxLabel <= 0) {
        console.error(`FAIL: room-label 全缩放档渲染 0（two-line format 表达式可能非法 → 静默零渲染）`)
        process.exit(3)
    }
    console.log(`OK: bundle 渲染非空；room-label 峰值 ${maxLabel}`)
}).catch((e) => { console.error('FATAL', e); process.exit(1) })
