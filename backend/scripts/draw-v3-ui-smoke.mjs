// Draw V3 UI smoke —— puppeteer-core + 系统 chromium，覆盖 6 引擎渲染 / 模板库 modal / Source 浮窗 / dark mode。
//
// 前置：drawv3-smoke 跑着（postgres 5533 / server 8280 / frontend 3200 / plantuml 内网）。
// 用法： node scripts/draw-v3-ui-smoke.mjs
// 产出： docs/change/202605180029-.../smoke-shots/*.png + results.json

import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const puppeteerPath = path.resolve('web/app/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const { default: puppeteer } = await import(pathToFileURL(puppeteerPath).href)

const FRONTEND = process.env.SMOKE_FRONTEND ?? 'http://localhost:3200'
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium'
const OUT_DIR = path.resolve('docs/change/202605180029-draw-ui-port-from-smart-excalidraw-next/smoke-shots')

const results = []
const record = (name, ok, detail = '') => {
    results.push({ name, ok, detail })
    console.log(`  ${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
    await fs.mkdir(OUT_DIR, { recursive: true })

    const browser = await puppeteer.launch({
        executablePath: CHROMIUM,
        headless: 'new',
        args: ['--no-sandbox', '--disable-dev-shm-usage'],
        defaultViewport: { width: 1440, height: 900 },
    })

    const page = await browser.newPage()
    page.on('pageerror', (e) => console.error('  [page error]', e.message))
    page.on('console', (m) => {
        if (m.type() === 'error') console.error('  [console error]', m.text().slice(0, 200))
    })

    console.log(`\n## 1. 登录 (${FRONTEND}/login)`)
    await page.goto(`${FRONTEND}/login`, { waitUntil: 'domcontentloaded', timeout: 20000 })
    await page.waitForSelector('button[type="submit"]', { timeout: 10000 })
    await Promise.all([
        page.click('button[type="submit"]'),
        page.waitForNavigation({ timeout: 15000 }).catch(() => null),
    ])
    const tokenOk = await page.evaluate(() => !!localStorage.getItem('token'))
    record('登录成功（localStorage.token 存在）', tokenOk)

    console.log('\n## 2. 打开 /draw')
    await page.goto(`${FRONTEND}/draw`, { waitUntil: 'networkidle2', timeout: 30000 })
    await sleep(2000)
    await page.screenshot({ path: path.join(OUT_DIR, '00-default.png') })
    const drawTitle = await page.title()
    record('/draw 页面加载（title="' + drawTitle + '"）', drawTitle.length > 0)

    const layoutInfo = await page.evaluate(() => {
        // react-resizable-panels 暴露 data-panel-group-id（v4）或 data-panel-group（旧版）。
        // 兜底：找两栏左右分布、宽度比例接近 28:72 的容器。
        const allDataAttr = document.querySelectorAll(
            '[data-panel-group-id], [data-panel-group], [class*="PanelGroup"]',
        ).length
        const main = document.querySelector('main') || document.body
        const wideChildren = Array.from(main.querySelectorAll('div'))
            .filter((d) => d.getBoundingClientRect().width > 250 && d.getBoundingClientRect().height > 400)
            .slice(0, 6)
            .map((d) => ({
                w: Math.round(d.getBoundingClientRect().width),
                h: Math.round(d.getBoundingClientRect().height),
            }))
        return { dataAttrPanels: allDataAttr, wideChildren }
    })
    record(
        '页面布局是两栏（有 data-panel-group 或 类似容器）',
        layoutInfo.dataAttrPanels >= 1 || layoutInfo.wideChildren.length >= 2,
        JSON.stringify(layoutInfo).slice(0, 200),
    )

    console.log('\n## 3. 6 引擎逐个切换 + 模板插入')
    // hasBuiltinTemplate: lib/templates.ts 当前只对 mermaid/plantuml/graphviz/excalidraw 有内置；
    // d2/drawio 没 builtin 模板 —— 切换引擎后由 useEngine 的默认 source 渲染。
    const engines = [
        { id: 'mermaid', display: 'Mermaid', hasBuiltinTemplate: true },
        { id: 'plantuml', display: 'PlantUML', hasBuiltinTemplate: true },
        { id: 'graphviz', display: 'Graphviz', hasBuiltinTemplate: true },
        { id: 'd2', display: 'D2', hasBuiltinTemplate: false },
        { id: 'excalidraw', display: 'Excalidraw', hasBuiltinTemplate: true },
        { id: 'drawio', display: 'Draw.io', hasBuiltinTemplate: false },
    ]

    for (const [idx, eng] of engines.entries()) {
        console.log(`\n  -- ${eng.id} (${eng.display}) --`)

        const clicked = await page.evaluate((display) => {
            const btns = Array.from(document.querySelectorAll('button'))
            const btn = btns.find((b) => b.textContent.trim() === display)
            if (!btn) return false
            btn.click()
            return true
        }, eng.display)
        record(`切换引擎 ${eng.id}`, clicked)
        if (!clicked) continue
        await sleep(700)

        // 只对有 builtin 模板的引擎走「打开 modal + 插入」流程；其余引擎依赖 useEngine 默认 source 渲染
        const opened = eng.hasBuiltinTemplate
            ? await page.evaluate(() => {
                  const btn = Array.from(document.querySelectorAll('button')).find((b) =>
                      b.textContent.includes('模板库'),
                  )
                  if (!btn) return false
                  btn.click()
                  return true
              })
            : false
        if (eng.hasBuiltinTemplate) record(`${eng.id}: 模板库 modal 打开`, opened)
        if (opened) {
            await sleep(600)
            // 模板库 modal 默认 tab 是「流程类」，d2/excalidraw/drawio 不在该 tab。
            // 先在所有 tab 里查该引擎的卡片：直接换 tab 也可，但简单做法是 evaluate 时遍历 tab 按钮。
            const tplPicked = await page.evaluate(async (engineId) => {
                const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
                const tabBtns = Array.from(
                    document.querySelectorAll('button.whitespace-nowrap.rounded-full'),
                )
                for (const tab of [null, ...tabBtns]) {
                    if (tab) {
                        tab.click()
                        await sleep(150)
                    }
                    const cards = Array.from(document.querySelectorAll('button.group'))
                    const card = cards.find((c) => {
                        const chip = c.querySelector('span.uppercase')
                        return chip && chip.textContent.trim().toLowerCase() === engineId
                    })
                    if (card) {
                        card.click()
                        return true
                    }
                }
                return false
            }, eng.id)
            record(`${eng.id}: 模板插入`, tplPicked)
            // 不论成功失败，确保 modal 关掉（点击模板会自动关；失败则按 ESC + 点 backdrop 双保险）
            if (!tplPicked) {
                await page.keyboard.press('Escape')
                await sleep(200)
                await page.evaluate(() => {
                    const closeBtn = document.querySelector('button[aria-label="关闭"]')
                    if (closeBtn) closeBtn.click()
                })
                await sleep(200)
            }
            await sleep(eng.id === 'plantuml' ? 3500 : 2200)
        }

        const assert = await page.evaluate((engineId) => {
            const result = {
                svgInMain: 0,
                canvas: 0,
                iframe: 0,
                bboxHeight: 0,
                excalidrawIcon: null,
                plantumlAspect: null,
                plantumlViewBox: null,
                drawioIframeOk: null,
            }
            const main = document.querySelector('main') || document.body
            result.svgInMain = main.querySelectorAll('svg').length
            result.canvas = document.querySelectorAll('canvas').length
            result.iframe = document.querySelectorAll('iframe').length

            const candidates = Array.from(main.querySelectorAll('svg, canvas, iframe'))
            const biggest = candidates
                .map((e) => ({ e, h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width }))
                .sort((a, b) => b.h * b.w - a.h * a.w)[0]
            if (biggest) result.bboxHeight = Math.round(biggest.h)

            if (engineId === 'excalidraw') {
                const iconSvg =
                    document.querySelector('.excalidraw .Stack svg') ||
                    document.querySelector('.excalidraw [class*="ToolIcon"] svg') ||
                    document.querySelector('.excalidraw .App-toolbar svg')
                if (iconSvg) {
                    const r = iconSvg.getBoundingClientRect()
                    result.excalidrawIcon = { w: Math.round(r.width), h: Math.round(r.height) }
                }
            }
            if (engineId === 'plantuml') {
                const svg = main.querySelector('svg')
                if (svg) {
                    result.plantumlAspect = svg.getAttribute('preserveAspectRatio')
                    result.plantumlViewBox = svg.getAttribute('viewBox')
                }
            }
            if (engineId === 'drawio') {
                const iframe = document.querySelector('iframe')
                if (iframe) {
                    const r = iframe.getBoundingClientRect()
                    result.drawioIframeOk = { w: Math.round(r.width), h: Math.round(r.height) }
                }
            }
            return result
        }, eng.id)

        const hasRender =
            assert.svgInMain > 0 || assert.canvas > 0 || assert.iframe > 0
        record(`${eng.id}: 有渲染产物`, hasRender, JSON.stringify(assert))

        if (eng.id === 'excalidraw') {
            const iconOk = assert.excalidrawIcon && assert.excalidrawIcon.w <= 60 && assert.excalidrawIcon.w > 0
            record(
                `${eng.id}: ToolIcon SVG 不是 588px 巨型（≤60px）`,
                !!iconOk,
                assert.excalidrawIcon ? JSON.stringify(assert.excalidrawIcon) : 'no icon found',
            )
        }
        if (eng.id === 'plantuml') {
            const aspectOk = assert.plantumlAspect !== 'none'
            record(
                `${eng.id}: preserveAspectRatio != "none"（normalizeSvg 生效）`,
                aspectOk,
                `actual: "${assert.plantumlAspect}"`,
            )
            record(`${eng.id}: SVG 有 viewBox`, !!assert.plantumlViewBox, assert.plantumlViewBox ?? 'null')
        }
        if (eng.id === 'drawio') {
            const iframeOk = assert.drawioIframeOk && assert.drawioIframeOk.h > 100
            record(
                `${eng.id}: iframe 高度 > 100px（0 高度 bug 已修）`,
                !!iframeOk,
                assert.drawioIframeOk ? JSON.stringify(assert.drawioIframeOk) : 'no iframe',
            )
        }

        await page.screenshot({
            path: path.join(OUT_DIR, `${String(idx + 1).padStart(2, '0')}-${eng.id}.png`),
        })
    }

    console.log('\n## 4. Source 浮窗 toggle')
    const sourceClicked = await page.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button')).find(
            (b) => b.textContent.trim() === 'Source',
        )
        if (!btn) return false
        btn.click()
        return true
    })
    record('Source 按钮可点击', sourceClicked)
    await sleep(1000)
    const sourceVisible = await page.evaluate(() => {
        const candidates = document.querySelectorAll(
            '[class*="fixed"][class*="bottom"], [class*="Floating"]',
        )
        return candidates.length > 0
    })
    record('Source 浮窗已浮起（fixed bottom 容器存在）', sourceVisible)
    await page.screenshot({ path: path.join(OUT_DIR, '07-source-floating.png') })

    // 关闭 Source 再继续
    await page.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button')).find(
            (b) => b.textContent.trim() === 'Source',
        )
        if (btn) btn.click()
    })
    await sleep(300)

    console.log('\n## 5. dark mode 切换')
    // theme 循环 light → dark → system，最多点 3 次确保命中 dark
    let isDark = false
    let clicks = 0
    for (let i = 0; i < 3 && !isDark; i++) {
        const clicked = await page.evaluate(() => {
            const btn = document.querySelector('button[aria-label="切换主题"]')
            if (!btn) return false
            btn.click()
            return true
        })
        if (!clicked) break
        clicks++
        await sleep(500)
        isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
    }
    record(`主题按钮可点击（共点 ${clicks} 次到 dark）`, clicks > 0)
    record('dark mode 已生效（<html class="dark">）', isDark)
    await page.screenshot({ path: path.join(OUT_DIR, '08-dark-mode.png') })

    await browser.close()

    const pass = results.filter((r) => r.ok).length
    const fail = results.length - pass
    console.log(`\n--- Summary: ${pass} pass · ${fail} fail · ${results.length} total ---`)

    await fs.writeFile(
        path.join(OUT_DIR, 'results.json'),
        JSON.stringify({ pass, fail, total: results.length, cases: results }, null, 2),
    )

    process.exit(fail === 0 ? 0 : 1)
}

main().catch((e) => {
    console.error('FATAL', e)
    process.exit(2)
})
