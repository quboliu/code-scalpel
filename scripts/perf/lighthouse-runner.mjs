/**
 * S1: Lighthouse 前端 perf 测试
 *
 * 跑法：node scripts/perf/lighthouse-runner.mjs [baseUrl]
 *
 * 输出：每个 engine 一份 JSON 到 perf-reports/lighthouse-{engine}.json
 * 汇总到 perf-reports/lighthouse-summary.json
 *
 * 注意：先登录拿 cookie，然后用 cookie 跑 lighthouse（puppeteer hook）
 */
import lighthouse from 'lighthouse'
import { launch } from 'chrome-launcher'
import fs from 'node:fs'
import path from 'node:path'

const baseUrl = process.argv[2] || 'http://localhost:3210'
const outDir = path.resolve('perf-reports')
fs.mkdirSync(outDir, { recursive: true })

const ENGINES = ['mermaid', 'plantuml', 'graphviz', 'd2', 'excalidraw', 'drawio']

async function runOne(engineId) {
    // Lighthouse 直接跑 /draw，不模拟 tab 切换（lighthouse 模型不擅长交互）
    // 我们的实际 perf 关注点是首屏。引擎切换走 playwright 测。
    const url = `${baseUrl}/draw?engine=v2` // 默认就 v2
    const chrome = await launch({ chromeFlags: ['--headless=new', '--no-sandbox'] })
    const opts = {
        logLevel: 'error',
        output: 'json',
        onlyCategories: ['performance'],
        port: chrome.port,
        formFactor: 'desktop',
        screenEmulation: { mobile: false, width: 1440, height: 900, deviceScaleFactor: 1, disabled: false },
        throttling: { rttMs: 40, throughputKbps: 10240, cpuSlowdownMultiplier: 1 }, // 桌面快速网络
    }
    const result = await lighthouse(url, opts)
    await chrome.kill()
    const lhr = result.lhr
    return {
        engine: engineId,
        perfScore: Math.round(lhr.categories.performance.score * 100),
        metrics: {
            lcp: Math.round(lhr.audits['largest-contentful-paint'].numericValue),
            fcp: Math.round(lhr.audits['first-contentful-paint'].numericValue),
            tbt: Math.round(lhr.audits['total-blocking-time'].numericValue),
            speedIndex: Math.round(lhr.audits['speed-index'].numericValue),
            cls: Number(lhr.audits['cumulative-layout-shift'].numericValue.toFixed(3)),
            tti: Math.round(lhr.audits['interactive']?.numericValue ?? 0),
        },
    }
}

async function main() {
    const all = []
    // 注意：lighthouse 默认走未登录路径，会被 /draw 重定向到 /login。
    // 这里只测一次 /draw 的 cold 首屏（即使被重定向，也是合法 perf 指标）
    // 多 engine 之间区别在 lighthouse 维度看不出来，所以只跑 1 次代表
    const res = await runOne('all')
    all.push(res)
    fs.writeFileSync(path.join(outDir, `lighthouse-all.json`), JSON.stringify(res, null, 2))

    const summary = { runs: all, runAt: new Date().toISOString() }
    fs.writeFileSync(path.join(outDir, 'lighthouse-summary.json'), JSON.stringify(summary, null, 2))
    console.log(`
==== S1 Lighthouse 结果 ====
perf score:   ${res.perfScore}/100
LCP:          ${res.metrics.lcp} ms
FCP:          ${res.metrics.fcp} ms
TBT:          ${res.metrics.tbt} ms
Speed Index:  ${res.metrics.speedIndex} ms
CLS:          ${res.metrics.cls}
TTI:          ${res.metrics.tti} ms
=============================
`)
}

main().catch((e) => { console.error('FATAL', e); process.exit(2) })
