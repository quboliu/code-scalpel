/**
 * S4: playwright 多用户并发模拟真实场景
 *
 * 跑法：node scripts/perf/playwright-multi-user.mjs [baseUrl] [N_USERS]
 *
 * 每个 user：登录 → /draw → 切到 PlantUML tab → 等 SVG → 切到 Mermaid → 等 SVG → 结束
 * 测量：每步耗时；汇总 p50 / p95 / 错误数
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const baseUrl = process.argv[2] || 'http://localhost:3210'
const N_USERS = Number(process.argv[3] || '20')
const outDir = path.resolve('perf-reports')
fs.mkdirSync(outDir, { recursive: true })

async function userSession(idx) {
    const browser = await chromium.launch({ headless: true })
    try {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
        const page = await ctx.newPage()
        const steps = {}

        const t0 = Date.now()
        await page.goto(`${baseUrl}/login`, { waitUntil: 'load' })
        await page.locator('input[type=email]').fill('admin@codescalpel.local')
        await page.locator('input[type=password]').fill('Admin123456!')
        await Promise.all([
            page.waitForURL(/codesets|draw|dashboard|\/$/, { timeout: 15000 }).catch(() => {}),
            page.locator('button:has-text("Access Dashboard"), button:has-text("Sign In"), button:has-text("登录")').first().click(),
        ])
        steps.login = Date.now() - t0

        const t1 = Date.now()
        await page.goto(`${baseUrl}/draw`, { waitUntil: 'load' })
        await page.waitForSelector('.monaco-editor', { timeout: 20000 })
        steps.drawLoad = Date.now() - t1

        // 切到 PlantUML 等 SVG
        const t2 = Date.now()
        await page.locator('button:has-text("PlantUML")').first().click()
        await page.waitForSelector('svg[data-diagram-type]', { timeout: 30000 })
        steps.plantumlRender = Date.now() - t2

        // 切到 Mermaid 等 SVG
        const t3 = Date.now()
        await page.locator('button:has-text("Mermaid")').first().click()
        await page.waitForSelector('svg[aria-roledescription], svg[id^="mmd-v2-"]', { timeout: 15000 })
        steps.mermaidRender = Date.now() - t3

        return { idx, ok: true, steps }
    } catch (e) {
        return { idx, ok: false, error: String(e).slice(0, 200) }
    } finally {
        await browser.close()
    }
}

function percentile(arr, p) {
    if (!arr.length) return 0
    const s = [...arr].sort((a, b) => a - b)
    const i = Math.min(Math.floor(s.length * p), s.length - 1)
    return s[i]
}

async function main() {
    console.log(`Starting ${N_USERS} concurrent users against ${baseUrl}/draw ...`)
    const t0 = Date.now()
    const results = await Promise.all(Array.from({ length: N_USERS }, (_, i) => userSession(i)))
    const totalMs = Date.now() - t0

    const ok = results.filter((r) => r.ok)
    const failed = results.filter((r) => !r.ok)
    const stepNames = ['login', 'drawLoad', 'plantumlRender', 'mermaidRender']
    const aggregates = {}
    for (const step of stepNames) {
        const vals = ok.map((r) => r.steps[step]).filter((v) => v != null)
        aggregates[step] = {
            n: vals.length,
            avg: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0,
            p50: percentile(vals, 0.5),
            p95: percentile(vals, 0.95),
            max: vals.length ? Math.max(...vals) : 0,
        }
    }
    const summary = {
        runAt: new Date().toISOString(),
        nUsers: N_USERS,
        totalElapsedMs: totalMs,
        successCount: ok.length,
        failedCount: failed.length,
        failedSamples: failed.slice(0, 5),
        aggregates,
    }
    fs.writeFileSync(path.join(outDir, 'playwright-multi-user.json'), JSON.stringify(summary, null, 2))
    console.log(`
==== S4 playwright 多用户并发 (${N_USERS} users) ====
总耗时:       ${totalMs} ms
成功:         ${ok.length}/${N_USERS}
失败:         ${failed.length}
各步骤耗时 (ms)：
  ${stepNames.map((s) => `${s.padEnd(16)} avg=${aggregates[s].avg} p50=${aggregates[s].p50} p95=${aggregates[s].p95} max=${aggregates[s].max}`).join('\n  ')}
${failed.length > 0 ? '\n失败样本：\n  ' + failed.slice(0, 3).map((f) => `idx=${f.idx} err=${f.error}`).join('\n  ') : ''}
===================================
`)
}

main().catch((e) => { console.error('FATAL', e); process.exit(2) })
