// drawv3 seed overhaul 视觉证据截图：/documents + /codesets 在新部署后的样子
import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const puppeteerPath = path.resolve('web/app/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const { default: puppeteer } = await import(pathToFileURL(puppeteerPath).href)

const FRONTEND = process.env.SMOKE_FRONTEND ?? 'http://localhost:3200'
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium'
const OUT_DIR = path.resolve('docs/change/202605181059-deploy-seed-overhaul/shots')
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
    page.on('pageerror', (e) => console.error('[page error]', e.message))

    await page.goto(`${FRONTEND}/login`, { waitUntil: 'domcontentloaded', timeout: 20000 })
    await page.waitForSelector('button[type="submit"]', { timeout: 10000 })
    await Promise.all([
        page.click('button[type="submit"]'),
        page.waitForNavigation({ timeout: 15000 }).catch(() => null),
    ])

    // 1. /doc-collections — 期望看到 157+ documents（导航 nav 写「Documents」但 URL 是 /doc-collections）
    await page.goto(`${FRONTEND}/doc-collections`, { waitUntil: 'networkidle2', timeout: 30000 })
    await sleep(2000)
    await page.screenshot({ path: path.join(OUT_DIR, '01-doc-collections.png') })
    console.log('saved 01-doc-collections.png')

    // 1b. 进入「我的文档」collection 看 documents 列表
    await page.evaluate(() => {
        const a = [...document.querySelectorAll('a')].find((el) => /我的文档|default/.test(el.textContent ?? ''))
        if (a) a.click()
    })
    await sleep(2500)
    await page.screenshot({ path: path.join(OUT_DIR, '01b-default-collection.png') })
    console.log('saved 01b-default-collection.png')

    // 2. /codesets — 期望看到 gin 项目
    await page.goto(`${FRONTEND}/codesets`, { waitUntil: 'networkidle2', timeout: 30000 })
    await sleep(2000)
    await page.screenshot({ path: path.join(OUT_DIR, '02-codesets.png') })
    console.log('saved 02-codesets.png')

    // 3. /diagram-sets — diagram_sets 表 6 builtin（不应被本任务影响，对照组）
    await page.goto(`${FRONTEND}/diagram-sets`, { waitUntil: 'networkidle2', timeout: 30000 })
    await sleep(2000)
    await page.screenshot({ path: path.join(OUT_DIR, '03-diagram-sets.png') })
    console.log('saved 03-diagram-sets.png')

    await browser.close()
}

main().catch((e) => { console.error('FATAL', e); process.exit(2) })
