#!/usr/bin/env node
/**
 * frontend-verify —— 对「真实部署的前端」做症状级验证的 puppeteer harness。
 *
 * 既是 library（require 拿 withPage / getToken / 帮手），也是 CLI（shot / errors）。
 *
 * 设计纪律（对应 CLAUDE.md 调试纪律 + 凭证处理纪律）：
 *   - 只打真实 deployed endpoint（默认 live 栈），不模拟、不 mock。
 *   - 登录态：token 走 shell env（CS_TOKEN）注入 localStorage；脚本绝不 echo / 落盘
 *     token 或密码。若没给 CS_TOKEN，才用 CS_EMAIL/CS_PASSWORD 现场 login。
 *   - 结论靠量 DOM（getBoundingClientRect / 计数 / localStorage），不靠"看着像"。
 *   - console error / pageerror 全程收集，作为冒烟门禁（有错退非零）。
 *
 * 环境变量：
 *   CS_BASE_URL   前端基址（默认 http://192.168.67.3:3000）
 *   CS_API_URL    后端 API 基址，用于 login（默认 http://localhost:8080/api/v1）
 *   CS_TOKEN      已有 JWT；给了就跳过 login（首选，凭证只留在 shell）
 *   CS_EMAIL      未给 CS_TOKEN 时的登录邮箱（默认 admin@codescalpel.local）
 *   CS_PASSWORD   未给 CS_TOKEN 时的登录密码（无默认；缺则报错并提示）
 *   CS_CHROMIUM   chromium 可执行路径（默认 /usr/bin/chromium）
 *   CS_VIEWPORT   视口 WxH（默认 1500x920）
 *   CS_HEADFUL    设为 1 则非 headless（调试用）
 */

const path = require('path')

// puppeteer-core 装在 <repo>/scripts/node_modules，不在本 skill 的祖先路径，
// 故先试常规 require，失败再按 repo 相对路径兜底。
function loadPuppeteer() {
    try {
        return require('puppeteer-core')
    } catch {
        const guess = path.resolve(__dirname, '../../../scripts/node_modules/puppeteer-core')
        return require(guess)
    }
}

const puppeteer = loadPuppeteer()

const BASE_URL = process.env.CS_BASE_URL || 'http://192.168.67.3:3000'
const API_URL = process.env.CS_API_URL || 'http://localhost:8080/api/v1'
const CHROMIUM = process.env.CS_CHROMIUM || '/usr/bin/chromium'

function parseViewport() {
    const raw = process.env.CS_VIEWPORT || '1500x920'
    const [w, h] = raw.split('x').map((n) => parseInt(n, 10))
    return { width: w || 1500, height: h || 920 }
}

/**
 * 拿 JWT：优先 env.CS_TOKEN（凭证留 shell，最干净）；否则用 email/password 现场登录。
 * 绝不打印 token / password。
 */
async function getToken() {
    if (process.env.CS_TOKEN) return process.env.CS_TOKEN
    const email = process.env.CS_EMAIL || 'admin@codescalpel.local'
    const password = process.env.CS_PASSWORD
    if (!password) {
        throw new Error(
            '缺凭证：请给 CS_TOKEN（首选），或 CS_EMAIL + CS_PASSWORD。' +
                ' demo 账号见 deployments/docker-compose.yml 的 NEXT_PUBLIC_DEFAULT_LOGIN_*。' +
                ' 凭证只走 shell env，不要 echo / 落盘明文。',
        )
    }
    const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
    })
    const json = await res.json()
    const token = json.token || (json.data && json.data.token)
    if (!token) throw new Error(`login 未拿到 token（HTTP ${res.status}）`)
    return token
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * 核心 harness。fn 收到 (page, ctx)，ctx 提供常用帮手。
 * 返回 fn 的返回值；结束打印 console error 计数；errcount>0 时 process.exitCode=1。
 *
 * opts:
 *   auth   是否注入登录态（默认 true）
 *   failOnConsoleError  有 console error 是否标记失败退出码（默认 true）
 */
async function withPage(opts, fn) {
    if (typeof opts === 'function') {
        fn = opts
        opts = {}
    }
    const { auth = true, failOnConsoleError = true } = opts || {}
    const errors = []
    const browser = await puppeteer.launch({
        executablePath: CHROMIUM,
        headless: process.env.CS_HEADFUL ? false : 'new',
        args: ['--no-sandbox'],
    })
    try {
        const page = await browser.newPage()
        await page.setViewport(parseViewport())
        page.on('console', (m) => {
            if (m.type() === 'error') errors.push(m.text())
        })
        page.on('pageerror', (e) => errors.push('PE:' + e.message))

        if (auth) {
            const token = await getToken()
            // 先落地一个同源页面再写 localStorage（localStorage 绑定 origin）。
            await page.goto(BASE_URL + '/workbench', { waitUntil: 'domcontentloaded' })
            await page.evaluate((t) => {
                localStorage.setItem('token', t)
                localStorage.setItem(
                    'auth-storage',
                    JSON.stringify({ state: { token: t, isAuthenticated: true }, version: 0 }),
                )
            }, token)
        }

        const ctx = {
            page,
            errors,
            BASE_URL,
            sleep,
            // 导航 + 等异步组件（mermaid/monaco 等）画完
            goto: async (url, settleMs = 2500) => {
                const full = url.startsWith('http') ? url : BASE_URL + url
                await page.goto(full, { waitUntil: 'networkidle2' })
                await sleep(settleMs)
            },
            shot: (out) => page.screenshot({ path: out }),
            // 量元素几何（结论靠量不靠看）
            measure: (selector) =>
                page.evaluate((sel) => {
                    const el = document.querySelector(sel)
                    if (!el) return null
                    const r = el.getBoundingClientRect()
                    return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) }
                }, selector),
            // 按可见文字点按钮（精确匹配优先）
            clickText: (texts) =>
                page.evaluate((texts) => {
                    for (const b of document.querySelectorAll('button,a')) {
                        const t = (b.textContent || '').trim()
                        if (texts.includes(t)) {
                            b.click()
                            return t
                        }
                    }
                    return null
                }, Array.isArray(texts) ? texts : [texts]),
            evaluate: (...a) => page.evaluate(...a),
        }

        const result = await fn(page, ctx)
        console.log('CONSOLE_ERRORS:', errors.length)
        if (errors.length) console.log(errors.slice(0, 8).join('\n'))
        if (failOnConsoleError && errors.length) process.exitCode = 1
        return result
    } finally {
        await browser.close()
    }
}

// ───────────────────────── CLI ─────────────────────────
async function cli() {
    const [cmd, a1, a2] = process.argv.slice(2)
    if (cmd === 'shot') {
        if (!a1) throw new Error('用法: verify.cjs shot <url|path> [outPath]')
        const out = a2 || '/tmp/frontend-verify-shot.png'
        await withPage(async (page, ctx) => {
            await ctx.goto(a1)
            await ctx.shot(out)
            console.log('SHOT_SAVED:', out)
        })
    } else if (cmd === 'errors') {
        if (!a1) throw new Error('用法: verify.cjs errors <url|path>')
        await withPage(async (page, ctx) => {
            await ctx.goto(a1)
        })
    } else {
        console.log('frontend-verify CLI\n  verify.cjs shot <url|path> [out]   截图 + 报 console error\n  verify.cjs errors <url|path>       只加载 + 报 console error\n库用法见 SKILL.md。')
    }
}

if (require.main === module) {
    cli().catch((e) => {
        console.error('ERR:', e.message)
        process.exit(2)
    })
}

module.exports = { withPage, getToken, sleep, BASE_URL, API_URL }
