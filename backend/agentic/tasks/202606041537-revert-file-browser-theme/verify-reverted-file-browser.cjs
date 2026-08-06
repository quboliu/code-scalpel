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

async function waitForMonaco(page) {
    await page.waitForSelector('.monaco-editor', { timeout: 30000 })
    await page.waitForFunction(() => {
        const editor = document.querySelector('.monaco-editor')
        return !!editor && editor.getBoundingClientRect().width > 300
    }, { timeout: 30000 })
}

async function capture(page, ctx, label, theme) {
    await page.evaluate((nextTheme) => {
        localStorage.setItem('files.code-theme', nextTheme)
    }, theme)
    await page.goto(`${process.env.CS_BASE_URL}/codesets/${projectId}/files?path=.changeset%2Fconfig.json`, {
        waitUntil: 'domcontentloaded',
        timeout: 45000,
    })
    await ctx.sleep(2500)
    await waitForMonaco(page)
    const metrics = await page.evaluate(() => {
        const root = document.querySelector('[style*="--fb-bg"]')
        const editor = document.querySelector('.monaco-editor')
        const status = document.querySelector('[class*="bg-[var(--fb-bg-status)]"]')
        const statusStyle = status ? getComputedStyle(status) : null
        const rootStyle = root ? getComputedStyle(root) : null
        return {
            vars: rootStyle ? {
                status: rootStyle.getPropertyValue('--fb-bg-status').trim(),
                indicator: rootStyle.getPropertyValue('--fb-indicator').trim(),
            } : null,
            editorClass: editor?.className || '',
            editorBg: editor ? getComputedStyle(editor).backgroundColor : '',
            statusBg: statusStyle?.backgroundColor || '',
            hasCustomThemeName: document.documentElement.outerHTML.includes('code-scalpel-light')
                || document.documentElement.outerHTML.includes('code-scalpel-dark'),
            hasCustomWrapper: Boolean(document.querySelector('.code-file-browser-monaco')),
        }
    })
    console.log(label, JSON.stringify(metrics))
    if (!metrics.vars) throw new Error(`${label}: 缺少文件浏览器主题变量`)
    if (metrics.vars.status !== '#007acc') throw new Error(`${label}: 状态栏没有回到 #007acc`)
    if (metrics.vars.indicator !== '#007fd4') throw new Error(`${label}: indicator 没有回到 #007fd4`)
    if (metrics.hasCustomThemeName) throw new Error(`${label}: DOM 仍残留 code-scalpel 自定义主题名`)
    if (metrics.hasCustomWrapper) throw new Error(`${label}: DOM 仍残留 code-file-browser-monaco wrapper`)
    if (theme === 'dark') {
        if (!metrics.editorClass.includes('vs-dark')) throw new Error(`${label}: dark 未恢复 vs-dark`)
    } else if (!/\bvs\b/.test(metrics.editorClass)) {
        throw new Error(`${label}: light 未恢复 Monaco vs/light class`)
    }
    await ctx.shot(path.join(outDir, `${label}.png`))
}

withPage(async (page, ctx) => {
    fs.mkdirSync(outDir, { recursive: true })
    await capture(page, ctx, 'reverted-light-file-browser', 'light')
    await capture(page, ctx, 'reverted-dark-file-browser', 'dark')
})
