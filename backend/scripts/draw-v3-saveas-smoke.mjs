// Draw V3 「我的图集」入口 + 另存为图集 端到端 smoke
//
// 前置：drawv3-smoke 跑着（postgres 5533 / server 8280 / frontend 3200）
// 用法：node scripts/draw-v3-saveas-smoke.mjs
// 产出：docs/change/202605180825-draw-diagram-sets-entry/smoke-shots/*.png + results.json

import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const puppeteerPath = path.resolve('web/app/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const { default: puppeteer } = await import(pathToFileURL(puppeteerPath).href)

const FRONTEND = process.env.SMOKE_FRONTEND ?? 'http://localhost:3200'
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium'
const OUT_DIR = path.resolve('docs/change/202605180825-draw-diagram-sets-entry/smoke-shots')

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

    // --- 1. 登录 ---
    console.log(`\n## 1. 登录`)
    await page.goto(`${FRONTEND}/login`, { waitUntil: 'domcontentloaded', timeout: 20000 })
    await page.waitForSelector('button[type="submit"]', { timeout: 10000 })
    await Promise.all([
        page.click('button[type="submit"]'),
        page.waitForNavigation({ timeout: 15000 }).catch(() => null),
    ])
    const tokenOk = await page.evaluate(() => !!localStorage.getItem('token'))
    record('登录成功', tokenOk)

    // --- 2. 打开 /draw + 截图 TopToolbar ---
    console.log('\n## 2. /draw 顶栏 + 「我的图集」按钮')
    await page.goto(`${FRONTEND}/draw`, { waitUntil: 'networkidle2', timeout: 30000 })
    await sleep(1500)
    const myDiagramsBtn = await page.$('a[aria-label="我的图集"]')
    record('TopToolbar 含「我的图集」按钮 (C1)', !!myDiagramsBtn)
    await page.screenshot({ path: path.join(OUT_DIR, '01-toolbar.png') })

    // --- 3. 点击跳转 /diagram-sets ---
    console.log('\n## 3. 跳转 /diagram-sets')
    if (myDiagramsBtn) {
        await Promise.all([
            myDiagramsBtn.click(),
            page.waitForNavigation({ timeout: 15000 }).catch(() => null),
        ])
        await sleep(1500)
        const urlOk = page.url().endsWith('/diagram-sets')
        record('URL 跳转到 /diagram-sets (C2)', urlOk, page.url())
        await page.screenshot({ path: path.join(OUT_DIR, '02-diagram-sets.png') })
    }

    // --- 4. 回 /draw 切到 mermaid 准备另存为 ---
    console.log('\n## 4. 回 /draw + 切到 mermaid')
    await page.goto(`${FRONTEND}/draw`, { waitUntil: 'networkidle2', timeout: 30000 })
    await sleep(1500)
    // 切引擎到 mermaid（保证有渲染内容、source 非空）
    await page.evaluate(() => {
        const sel = document.querySelector('select') || document.querySelector('[role="combobox"]')
        if (sel && sel.tagName === 'SELECT') {
            sel.value = 'mermaid'
            sel.dispatchEvent(new Event('change', { bubbles: true }))
        }
    })
    await sleep(800)

    // --- 5. 点 Export 打开下拉 ---
    console.log('\n## 5. ExportMenu 下拉 + 「另存为图集…」')
    // 项目里 Export 按钮文字含「导出」（ExportMenu.tsx 第 48 行）或「Export」（TopToolbar.tsx 第 106 行）
    // ExportMenu 实际是 CanvasArea 的子组件，按 "导出" 文字找
    const exportBtn = await page.evaluateHandle(() => {
        const btns = [...document.querySelectorAll('button')]
        return btns.find((b) => /导出/.test(b.textContent ?? ''))
    })
    const exportBtnEl = exportBtn.asElement ? exportBtn.asElement() : null
    record('Export 下拉按钮可见', !!exportBtnEl)
    if (exportBtnEl) {
        await exportBtnEl.click()
        await sleep(400)
        await page.screenshot({ path: path.join(OUT_DIR, '03-export-dropdown.png') })

        // 找「另存为图集…」按钮
        const saveAsBtnHandle = await page.evaluateHandle(() => {
            const btns = [...document.querySelectorAll('button')]
            return btns.find((b) => /另存为图集/.test(b.textContent ?? ''))
        })
        const saveAsBtnEl = saveAsBtnHandle.asElement ? saveAsBtnHandle.asElement() : null
        record('下拉含「另存为图集…」选项 (C3)', !!saveAsBtnEl)
        if (saveAsBtnEl) {
            await saveAsBtnEl.click()
            await sleep(500)
        }
    }

    // --- 6. SaveAsDialog 出现 + 填表 + 保存 ---
    console.log('\n## 6. SaveAsDialog 填表 + 保存')
    await page.waitForSelector('#save-as-name', { timeout: 5000 }).catch(() => null)
    const nameInput = await page.$('#save-as-name')
    record('SaveAsDialog 弹起 (C4)', !!nameInput)
    await page.screenshot({ path: path.join(OUT_DIR, '04-saveas-dialog.png') })

    const uniqueName = `saveas-puppeteer-${Date.now()}`
    let createdOk = false
    if (nameInput) {
        await nameInput.type(uniqueName, { delay: 10 })
        const descInput = await page.$('#save-as-desc')
        if (descInput) await descInput.type('从 puppeteer 创建', { delay: 10 })
        const tagsInput = await page.$('#save-as-tags')
        if (tagsInput) await tagsInput.type('smoke, puppeteer', { delay: 10 })
        await sleep(300)
        await page.screenshot({ path: path.join(OUT_DIR, '05-saveas-filled.png') })

        // 点保存
        const saveBtnHandle = await page.evaluateHandle(() => {
            const btns = [...document.querySelectorAll('button')]
            return btns.find((b) => /^(保存|保存中)/.test(b.textContent?.trim() ?? ''))
        })
        const saveBtnEl = saveBtnHandle.asElement ? saveBtnHandle.asElement() : null
        if (saveBtnEl) {
            await saveBtnEl.click()
            await sleep(2500)
            // dialog 关闭 = 成功
            const stillOpen = await page.$('#save-as-name')
            createdOk = !stillOpen
        }
        record('提交后 dialog 关闭 (C5 间接证据)', createdOk, `name=${uniqueName}`)
        await page.screenshot({ path: path.join(OUT_DIR, '06-after-save.png') })
    }

    // --- 7. /diagram-sets 列表能看到新条目 ---
    console.log('\n## 7. /diagram-sets 列表确认新条目')
    await page.goto(`${FRONTEND}/diagram-sets?source_kind=user&q=${uniqueName}`, {
        waitUntil: 'networkidle2',
        timeout: 30000,
    })
    await sleep(2000)
    const foundInList = await page.evaluate((name) => document.body.innerText.includes(name), uniqueName)
    record('新条目出现在 /diagram-sets (C6)', foundInList, uniqueName)
    await page.screenshot({ path: path.join(OUT_DIR, '07-list-with-new-item.png') })

    // --- summary ---
    await fs.writeFile(path.join(OUT_DIR, 'results.json'), JSON.stringify(results, null, 2))
    const pass = results.filter((r) => r.ok).length
    const fail = results.length - pass
    console.log(`\n--- Summary: ${pass} pass · ${fail} fail · ${results.length} total ---`)
    await browser.close()
    if (fail > 0) process.exit(1)
}

main().catch((err) => {
    console.error('FATAL', err)
    process.exit(2)
})
