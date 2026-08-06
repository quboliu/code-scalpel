#!/usr/bin/env node

const fs = require('fs')
const path = require('path')

const repoRoot = path.resolve(__dirname, '../../..')
const compose = fs.readFileSync(path.join(repoRoot, 'deployments/docker-compose.yml'), 'utf8')

function composeValue(key) {
    const match = compose.match(new RegExp(`${key}=([^\\n\\r]+)`))
    return match ? match[1].trim().replace(/^['"]|['"]$/g, '') : ''
}

process.env.CS_BASE_URL = process.env.CS_BASE_URL || 'http://localhost:3000'
process.env.CS_API_URL = process.env.CS_API_URL || 'http://localhost:8080/api/v1'
process.env.CS_EMAIL = process.env.CS_EMAIL || composeValue('NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL') || 'admin@codescalpel.local'
process.env.CS_PASSWORD = process.env.CS_PASSWORD || composeValue('NEXT_PUBLIC_DEFAULT_LOGIN_PASSWORD')
process.env.CS_VIEWPORT = process.env.CS_VIEWPORT || '1600x950'

const { withPage } = require(path.join(repoRoot, '.agents/skills/frontend-verify/verify.cjs'))

const projectId = 'ba927a56-422f-4b14-ac05-af72bc28f7f1'
const outDir = path.join(__dirname, 'screenshots')

function filesUrl(filePath, line) {
    const params = new URLSearchParams({ path: filePath })
    if (line) params.set('line', String(line))
    return `/codesets/${projectId}/files?${params.toString()}`
}

async function waitForMonaco(page) {
    await page.waitForSelector('.monaco-editor', { timeout: 30000 })
    await page.waitForFunction(() => {
        const editor = document.querySelector('.monaco-editor')
        return !!editor && editor.getBoundingClientRect().width > 300
    }, { timeout: 30000 })
}

async function capture(page, ctx, label, url, theme) {
    await page.evaluate((nextTheme) => {
        localStorage.setItem('files.code-theme', nextTheme)
    }, theme)
    const fullUrl = url.startsWith('http') ? url : process.env.CS_BASE_URL + url
    await page.goto(fullUrl, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await ctx.sleep(3500)
    await waitForMonaco(page)
    const targetLine = Number(new URL(fullUrl).searchParams.get('line') || 0)
    if (targetLine > 0) {
        await page.waitForFunction((line) => {
            const editor = window.monaco?.editor?.getEditors?.()[0]
            return editor?.getPosition?.()?.lineNumber === line
        }, { timeout: 30000 }, targetLine)
        await ctx.sleep(500)
    }
    const metrics = await page.evaluate(() => {
        const editorApi = window.monaco?.editor?.getEditors?.()[0]
        const position = editorApi?.getPosition?.() || null
        const model = editorApi?.getModel?.()
        const targetLine = Number(new URL(location.href).searchParams.get('line') || 0)
        const targetDecorations = targetLine > 0
            ? (model?.getLineDecorations?.(targetLine) || []).filter((dec) => dec.options?.className === 'highlighted-line')
            : []
        const visibleLineNumbers = [...document.querySelectorAll('.margin-view-overlays .line-numbers')]
            .map((el) => Number((el.textContent || '').trim()))
            .filter((n) => Number.isFinite(n))
        const root = document.querySelector('[style*="--fb-bg"]')
        const editor = document.querySelector('.monaco-editor')
        const status = document.querySelector('[class*="bg-[var(--fb-bg-status)]"]')
        const minimap = document.querySelector('.minimap')
        const line = document.querySelector('.highlighted-line')
        const cs = (el) => el ? getComputedStyle(el) : null
        return {
            vars: root ? {
                bg: getComputedStyle(root).getPropertyValue('--fb-bg').trim(),
                status: getComputedStyle(root).getPropertyValue('--fb-bg-status').trim(),
                indicator: getComputedStyle(root).getPropertyValue('--fb-indicator').trim(),
            } : null,
            editor: editor ? {
                bg: cs(editor).backgroundColor,
                w: Math.round(editor.getBoundingClientRect().width),
                h: Math.round(editor.getBoundingClientRect().height),
            } : null,
            status: status ? {
                bg: cs(status).backgroundColor,
                color: cs(status).color,
                text: status.textContent?.slice(0, 120),
            } : null,
            minimap: minimap ? {
                visible: true,
                opacity: cs(minimap).opacity,
                w: Math.round(minimap.getBoundingClientRect().width),
            } : { visible: false },
            position,
            highlightedLine: targetLine > 0 ? targetDecorations.length > 0 : !!line,
            visibleLineNumbers: visibleLineNumbers.slice(0, 8),
            targetVisible: targetLine > 0
                ? visibleLineNumbers.some((lineNo) => Math.abs(lineNo - targetLine) <= 3)
                : false,
            blueLeak: document.body.innerText.includes('#007acc'),
        }
    })
    console.log(label, JSON.stringify(metrics))
    if (!metrics.vars || !metrics.editor || !metrics.status) {
        throw new Error(`${label}: 缺少文件浏览器主题根、Monaco 或状态栏`)
    }
    if (theme === 'light') {
        if (metrics.vars.bg !== '#fbfaf7') throw new Error(`${label}: light --fb-bg 异常 ${metrics.vars.bg}`)
        if (metrics.vars.status !== '#ebe6dc') throw new Error(`${label}: light --fb-bg-status 异常 ${metrics.vars.status}`)
        if (metrics.vars.indicator !== '#b8874d') throw new Error(`${label}: light --fb-indicator 异常 ${metrics.vars.indicator}`)
    } else {
        if (metrics.vars.bg !== '#10100f') throw new Error(`${label}: dark --fb-bg 异常 ${metrics.vars.bg}`)
        if (metrics.vars.status !== '#171614') throw new Error(`${label}: dark --fb-bg-status 异常 ${metrics.vars.status}`)
        if (metrics.vars.indicator !== '#d4a574') throw new Error(`${label}: dark --fb-indicator 异常 ${metrics.vars.indicator}`)
    }
    if (metrics.blueLeak) throw new Error(`${label}: 页面仍泄漏 #007acc 文本`)
    if (targetLine > 0) {
        if (metrics.position?.lineNumber !== targetLine) {
            throw new Error(`${label}: target line 未定位到 ${targetLine}`)
        }
        if (!metrics.highlightedLine) throw new Error(`${label}: target line 没有 highlighted-line decoration`)
        if (!metrics.targetVisible) {
            throw new Error(`${label}: target line 未在截图视口附近可见，当前可见行 ${metrics.visibleLineNumbers.join(', ')}`)
        }
        if (!metrics.minimap.visible || metrics.minimap.w < 40) {
            throw new Error(`${label}: 长文件 minimap 未保持可见`)
        }
    } else if (metrics.minimap.visible && metrics.minimap.w > 40) {
        throw new Error(`${label}: 短文件 minimap 未安静隐藏`)
    }
    await ctx.shot(path.join(outDir, `${label}.png`))
}

withPage(async (page, ctx) => {
    fs.mkdirSync(outDir, { recursive: true })

    await capture(page, ctx, 'files-light-short-json', filesUrl('.changeset/config.json'), 'light')
    await capture(page, ctx, 'files-light-long-ts-target', filesUrl('packages/zod/src/v3/types.ts', 120), 'light')
    await capture(page, ctx, 'files-dark-short-json', filesUrl('.changeset/config.json'), 'dark')
    await capture(page, ctx, 'files-dark-long-ts-target', filesUrl('packages/zod/src/v3/types.ts', 120), 'dark')

    await page.reload({ waitUntil: 'networkidle2' })
    await waitForMonaco(page)
    const persistedTheme = await page.evaluate(() => localStorage.getItem('files.code-theme'))
    console.log('persisted-theme', persistedTheme)
    if (persistedTheme !== 'dark') throw new Error(`主题持久化异常：${persistedTheme}`)
})
