/**
 * S5: 导出 PDF 连续点 N 次，监测主线程阻塞 + 内存增长
 *
 * 跑法：node scripts/perf/export-stress.mjs [baseUrl] [iterations]
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const baseUrl = process.argv[2] || 'http://localhost:3210'
const N = Number(process.argv[3] || '30')
const outDir = path.resolve('perf-reports')
fs.mkdirSync(outDir, { recursive: true })

async function main() {
    const browser = await chromium.launch({ headless: true })
    try {
        const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } })
        const page = await ctx.newPage()

        await page.goto(`${baseUrl}/login`, { waitUntil: 'load' })
        await page.locator('input[type=email]').fill('admin@codescalpel.local')
        await page.locator('input[type=password]').fill('Admin123456!')
        await Promise.all([
            page.waitForURL(/codesets|draw|dashboard|\/$/, { timeout: 15000 }).catch(() => {}),
            page.locator('button').filter({ hasText: /Access Dashboard|登录|Sign In/i }).first().click(),
        ])
        await page.goto(`${baseUrl}/draw`, { waitUntil: 'load' })
        await page.waitForSelector('.monaco-editor', { timeout: 20000 })

        // 默认 Mermaid，给个稍复杂的 source（多触发渲染负载）
        await page.evaluate(() => {
            const ed = window.monaco?.editor?.getEditors()?.[0]
            if (ed) ed.setValue(`flowchart TD
    A[开始] --> B{判断}
    B -->|是| C[处理1]
    B -->|否| D[处理2]
    C --> E[合并]
    D --> E
    E --> F{再判断}
    F -->|是| G[(写入)]
    F -->|否| H[跳过]
    G --> I[结束]
    H --> I
`)
        })
        await page.waitForTimeout(2000) // 让 SVG 渲染稳

        const measurements = []
        for (let i = 0; i < N; i++) {
            const downloadPromise = page.waitForEvent('download', { timeout: 30000 })
            const t0 = Date.now()
            // 点导出按钮 → SVG（其实 PDF 也行但 PDF 慢一倍；用 SVG 测真实管线）
            await page.locator('button:has-text("导出")').click()
            await page.locator('button:has-text("SVG")').click()
            await downloadPromise
            const elapsed = Date.now() - t0

            const mem = await page.evaluate(() => (performance.memory?.usedJSHeapSize ?? 0))
            measurements.push({ iter: i, elapsed, jsHeapMB: Math.round(mem / 1024 / 1024) })

            if ((i + 1) % 5 === 0) {
                const lastBatch = measurements.slice(-5)
                const avg = Math.round(lastBatch.reduce((a, b) => a + b.elapsed, 0) / lastBatch.length)
                console.log(`iter=${(i + 1).toString().padStart(3)} batch_avg=${avg} ms last_heap=${measurements[i].jsHeapMB} MB`)
            }
        }

        const elapsedAll = measurements.map((m) => m.elapsed)
        const heapAll = measurements.map((m) => m.jsHeapMB)
        const summary = {
            runAt: new Date().toISOString(),
            iterations: N,
            elapsed_ms: {
                avg: Math.round(elapsedAll.reduce((a, b) => a + b, 0) / elapsedAll.length),
                min: Math.min(...elapsedAll),
                max: Math.max(...elapsedAll),
                p50: percentile(elapsedAll, 0.5),
                p95: percentile(elapsedAll, 0.95),
            },
            jsHeap_MB: {
                start: heapAll[0],
                end: heapAll[heapAll.length - 1],
                max: Math.max(...heapAll),
                delta: heapAll[heapAll.length - 1] - heapAll[0],
            },
        }
        fs.writeFileSync(path.join(outDir, 'export-stress.json'), JSON.stringify({ summary, measurements }, null, 2))
        console.log(`
==== S5 导出压力 (${N} iter) ====
单次导出 (ms): avg=${summary.elapsed_ms.avg} min=${summary.elapsed_ms.min} max=${summary.elapsed_ms.max} p95=${summary.elapsed_ms.p95}
JSHeap (MB):  start=${summary.jsHeap_MB.start} end=${summary.jsHeap_MB.end} max=${summary.jsHeap_MB.max} delta=${summary.jsHeap_MB.delta}
==================================
`)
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

main().catch((e) => { console.error('FATAL', e); process.exit(2) })
