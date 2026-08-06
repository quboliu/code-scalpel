// 补一张：切到 mermaid + dark mode 看 frontend 壳的真实 dark 背景（drawio iframe 占屏会遮住效果）
import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const puppeteerPath = path.resolve('web/app/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const { default: puppeteer } = await import(pathToFileURL(puppeteerPath).href)

const OUT_DIR = path.resolve('docs/change/202605180029-draw-ui-port-from-smart-excalidraw-next/smoke-shots')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await puppeteer.launch({
    executablePath: '/usr/bin/chromium',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1440, height: 900 },
})
const page = await browser.newPage()

await page.goto('http://localhost:3200/login', { waitUntil: 'domcontentloaded' })
await page.waitForSelector('button[type="submit"]')
await Promise.all([page.click('button[type="submit"]'), page.waitForNavigation().catch(() => null)])

await page.goto('http://localhost:3200/draw', { waitUntil: 'networkidle2' })
await sleep(2000)

// 切到 mermaid
await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Mermaid')
    if (btn) btn.click()
})
await sleep(1500)

// 切 dark mode（点 2 次：light → dark）
for (let i = 0; i < 2; i++) {
    await page.evaluate(() => document.querySelector('button[aria-label="切换主题"]')?.click())
    await sleep(400)
}

const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
console.log('isDark:', isDark)

await page.screenshot({ path: path.join(OUT_DIR, '09-mermaid-dark.png') })

await browser.close()
console.log('saved 09-mermaid-dark.png')
