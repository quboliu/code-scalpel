// Cody 页面感知 + 动作桥 smoke —— puppeteer-core + 系统 chromium。
//
// 前置：cody-verify 栈跑着（frontend 3300 / server 8380）。
// 用法：node scripts/cody-page-awareness-smoke.mjs
// 产出：/tmp/cody-smoke-shots/*.png + 控制台 ✅/❌

import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const puppeteerPath = path.resolve('web/app/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')
const { default: puppeteer } = await import(pathToFileURL(puppeteerPath).href)

const FRONTEND = process.env.SMOKE_FRONTEND ?? 'http://192.168.67.3:3300'
const API = process.env.SMOKE_API ?? 'http://192.168.67.3:8380'
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium'
const OUT_DIR = '/tmp/cody-smoke-shots'
const EMAIL = process.env.SMOKE_EMAIL ?? 'admin@codescalpel.local'
const PASSWORD = process.env.SMOKE_PASSWORD ?? 'Admin123456!'
const EMAIL_PLACEHOLDER = EMAIL // 预填值与目标 email 相同时跳过手动输入

const results = []
const record = (name, ok, detail = '') => {
    results.push({ name, ok, detail })
    console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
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
    const consoleErrors = []
    page.on('pageerror', (e) => consoleErrors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)) })

    // 捕获 advisor chat 请求体里是否带 page_context
    let sawPageContext = false
    let pageContextSample = ''
    page.on('request', (req) => {
        if (req.url().includes('/advisor/') && req.url().includes('/chat') && req.method() === 'POST') {
            try {
                const body = JSON.parse(req.postData() || '{}')
                if (body.page_context) {
                    sawPageContext = true
                    pageContextSample = body.page_context.slice(0, 400)
                }
            } catch { /* ignore */ }
        }
    })

    try {
        // —— 登录 ——
        await page.goto(`${FRONTEND}/login`, { waitUntil: 'networkidle2', timeout: 30000 })
        await page.waitForSelector('input[type="email"], input[name="email"]', { timeout: 15000 })
        // 表单通常已预填 bootstrap admin 凭证。仅当未预填正确 email 时才手动输入
        // （用 React-friendly 的 native setter + input 事件，避免 type 叠加预填值）。
        const prefilled = await page.evaluate(() => document.querySelector('input[type="email"]')?.value || '')
        if (prefilled.trim() !== EMAIL_PLACEHOLDER) {
            await page.evaluate((email, pw) => {
                const setVal = (el, v) => {
                    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
                    setter.call(el, v)
                    el.dispatchEvent(new Event('input', { bubbles: true }))
                }
                setVal(document.querySelector('input[type="email"]'), email)
                setVal(document.querySelector('input[type="password"]'), pw)
            }, EMAIL, PASSWORD)
        }
        // 用 form.requestSubmit 触发 React onSubmit（page.click 在该自定义 Button 上不稳定）
        await page.evaluate(() => { const f = document.querySelector('form'); if (f) f.requestSubmit() })
        // 等 token 落到 localStorage（client-side 登录，可能无整页跳转）
        let loggedIn = false
        for (let i = 0; i < 20; i++) {
            await sleep(1000)
            const tk = await page.evaluate(() => localStorage.getItem('token'))
            if (tk) { loggedIn = true; break }
        }
        await sleep(1000)
        record('登录', loggedIn, page.url())

        // —— 找一个 codeset id（通过 API 列项目）——
        const token = await page.evaluate(() => localStorage.getItem('token'))
        const projResp = await fetch(`${API.replace(/\/$/, '')}/api/v1/projects`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        }).then((r) => r.json()).catch(() => null)
        const projects = projResp?.projects ?? projResp?.data ?? projResp ?? []
        const codesetId = Array.isArray(projects) && projects.length ? (projects[0].id ?? projects[0].ID) : null
        record('取得 codeset id', !!codesetId, String(codesetId))
        if (!codesetId) throw new Error('no codeset to test')

        // —— 进入 codeset 图谱页 ——
        const graphUrl = `${FRONTEND}/codesets/${codesetId}/graph`
        await page.goto(graphUrl, { waitUntil: 'networkidle2', timeout: 30000 })
        await sleep(2500)
        await page.screenshot({ path: `${OUT_DIR}/01-graph-page.png` })
        record('进入 codeset 图谱页', page.url().includes('/graph'), page.url())

        // —— 唤出 Cody（Ctrl+`）——
        await page.keyboard.down('Control'); await page.keyboard.press('Backquote'); await page.keyboard.up('Control')
        await sleep(900)
        const codyInput = await page.$('input[placeholder*="Cody"], input[placeholder*="问"]')
        record('唤出 Cody bar', !!codyInput)
        await page.screenshot({ path: `${OUT_DIR}/02-cody-summoned.png` })

        // —— 页面感知 Q&A：问「我现在在哪个页面，这个页面能干嘛」——
        const Q1 = '我现在在哪个页面？这个页面能干嘛？用一句话回答。'
        await codyInput.click()
        await page.keyboard.type(Q1)
        await page.keyboard.press('Enter')
        // 等流式回答（最长 60s）
        let answer1 = ''
        for (let i = 0; i < 60; i++) {
            await sleep(1000)
            answer1 = await page.evaluate(() => document.body.innerText)
            if (/图谱|graph|codeset|代码集|结构/i.test(answer1) && answer1.length > 0) {
                // 等回答稳定
            }
            const streaming = await page.evaluate(() => !!document.querySelector('[data-streaming="true"]'))
            if (i > 6 && !streaming) break
        }
        await page.screenshot({ path: `${OUT_DIR}/03-awareness-answer.png` })
        const awarenessOk = /图谱|graph|结构|代码|codeset/i.test(answer1)
        record('页面感知 Q&A 回答提及当前页面', awarenessOk, sawPageContext ? 'page_context 已随请求发送' : 'page_context 未发送!')
        record('请求体携带 page_context', sawPageContext, pageContextSample)

        await sleep(1500)

        // —— 动作桥：让 Cody 帮我导航到文件页 ——
        const beforeUrl = page.url()
        const Q2 = '帮我打开这个 codeset 的「文件」tab。'
        // 重新定位输入框（可能已展开成 panel）
        const input2 = await page.$('textarea, input[placeholder*="消息"], input[placeholder*="Cody"], input[placeholder*="问"]')
        if (input2) {
            await input2.click()
            await page.keyboard.type(Q2)
            await page.keyboard.press('Enter')
        } else {
            record('定位第二轮输入框', false)
        }
        // 等 agent 触发 request_page_action → 前端 router.push 到 /files
        let navigated = false
        for (let i = 0; i < 75; i++) {
            await sleep(1000)
            if (page.url().includes('/files')) { navigated = true; break }
        }
        await page.screenshot({ path: `${OUT_DIR}/04-after-action.png` })
        record('动作桥：Cody 导航到 files 页', navigated, `before=${beforeUrl} after=${page.url()}`)

        record('页面无 console pageerror', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
    } catch (e) {
        record('未捕获异常', false, e.message)
    } finally {
        await fs.writeFile(`${OUT_DIR}/results.json`, JSON.stringify(results, null, 2))
        await browser.close()
    }

    const failed = results.filter((r) => !r.ok)
    console.log(`\n结果：${results.length - failed.length}/${results.length} 通过`)
    if (failed.length) process.exitCode = 1
}

main()
