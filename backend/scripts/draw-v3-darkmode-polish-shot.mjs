// Draw V3 dark mode polish 视觉对比截图
//
// 前置：drawv3-smoke 跑着 + dark mode polish 改动已 rebuild
// 用法：node scripts/draw-v3-darkmode-polish-shot.mjs
// 产出：docs/change/202605180848-draw-darkmode-polish/shots/*.png

import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const puppeteerPath = path.resolve('web/app/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const { default: puppeteer } = await import(pathToFileURL(puppeteerPath).href)

const FRONTEND = process.env.SMOKE_FRONTEND ?? 'http://localhost:3200'
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium'
const OUT_DIR = path.resolve('docs/change/202605180848-draw-darkmode-polish/shots')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function setDark(page, want) {
    const max = 3
    for (let i = 0; i < max; i++) {
        const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
        if (isDark === want) return true
        const themeBtn = await page.$('button[aria-label="切换主题"]')
        if (!themeBtn) return false
        await themeBtn.click()
        await sleep(500)
    }
    return false
}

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

    // 1. 登录
    await page.goto(`${FRONTEND}/login`, { waitUntil: 'domcontentloaded', timeout: 20000 })
    await page.waitForSelector('button[type="submit"]', { timeout: 10000 })
    await Promise.all([
        page.click('button[type="submit"]'),
        page.waitForNavigation({ timeout: 15000 }).catch(() => null),
    ])

    // 2. /draw + 切 dark
    await page.goto(`${FRONTEND}/draw`, { waitUntil: 'networkidle2', timeout: 30000 })
    await sleep(1500)
    const darkOk = await setDark(page, true)
    console.log(`dark mode: ${darkOk ? 'on' : 'failed'}`)
    await sleep(500)
    await page.screenshot({ path: path.join(OUT_DIR, '01-dark-default.png') })

    // 3. dark + 切到 mermaid + 模板 → 看 active state 鹅黄
    await page.evaluate(() => {
        const btns = [...document.querySelectorAll('button')]
        const m = btns.find((b) => /Mermaid/i.test(b.textContent ?? ''))
        m?.click()
    })
    await sleep(600)
    await page.screenshot({ path: path.join(OUT_DIR, '02-dark-mermaid-active.png') })

    // 4. dark + 打开 SaveAsDialog 看自然程度
    const exportBtn = await page.evaluateHandle(() => {
        const btns = [...document.querySelectorAll('button')]
        return btns.find((b) => /导出/.test(b.textContent ?? ''))
    })
    const exportBtnEl = exportBtn.asElement ? exportBtn.asElement() : null
    if (exportBtnEl) {
        await exportBtnEl.click()
        await sleep(400)
        const saveAsBtnHandle = await page.evaluateHandle(() => {
            const btns = [...document.querySelectorAll('button')]
            return btns.find((b) => /另存为图集/.test(b.textContent ?? ''))
        })
        const saveAsBtnEl = saveAsBtnHandle.asElement ? saveAsBtnHandle.asElement() : null
        if (saveAsBtnEl) {
            await saveAsBtnEl.click()
            await sleep(500)
            await page.screenshot({ path: path.join(OUT_DIR, '03-dark-saveas-dialog.png') })
            // 关闭
            await page.keyboard.press('Escape')
            await sleep(300)
        }
    }

    // 5. 切回 light 看不退化
    const lightOk = await setDark(page, false)
    console.log(`light mode: ${lightOk ? 'on' : 'failed'}`)
    await sleep(500)
    await page.screenshot({ path: path.join(OUT_DIR, '04-light-default.png') })

    console.log(`Saved 4 screenshots to ${OUT_DIR}`)
    await browser.close()
}

main().catch((e) => {
    console.error('FATAL', e)
    process.exit(2)
})
