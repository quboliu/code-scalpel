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

const { withPage, getToken } = require(path.join(repoRoot, '.agents/skills/frontend-verify/verify.cjs'))

const projectId = 'ba927a56-422f-4b14-ac05-af72bc28f7f1'
const fallbackDocumentId = '1240f37e-9028-4f59-82e3-3f0b14ae2c19'
const outDir = path.join(__dirname, 'screenshots-other-monaco')

async function apiFetch(apiPath, init = {}) {
    const token = await getToken()
    const res = await fetch(`${process.env.CS_API_URL}${apiPath}`, {
        ...init,
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...(init.headers || {}),
        },
    })
    if (!res.ok) {
        const text = await res.text()
        throw new Error(`${apiPath} HTTP ${res.status}: ${text.slice(0, 200)}`)
    }
    if (res.status === 204) return null
    return res.json()
}

function flattenFiles(root) {
    const files = []
    const walk = (node) => {
        if (!node) return
        if (node.type === 'file') files.push(node)
        for (const child of node.children || []) walk(child)
    }
    walk(root)
    return files
}

async function pickDocumentId() {
    try {
        const data = await apiFetch('/documents?page_size=10')
        const doc = data.documents?.find((item) => item.id) || data.documents?.[0]
        return doc?.id || fallbackDocumentId
    } catch {
        return fallbackDocumentId
    }
}

async function ensureSpaceMarkdown() {
    const tree = await apiFetch(`/projects/${projectId}/space/tree`)
    const existing = flattenFiles(tree.root).find((item) => /\.md$/i.test(item.path || item.name || ''))
    if (existing?.path) return existing.path

    const pathName = 'agentic-theme-check.md'
    await apiFetch(`/projects/${projectId}/space/items`, {
        method: 'POST',
        body: JSON.stringify({
            path: pathName,
            item_type: 'file',
            content: '# Theme Check\n\nThis markdown file exists for Monaco theme regression screenshots.\n',
            visibility: 'project',
            change_summary: '新增 Monaco 主题回归验证文件',
        }),
    })
    return pathName
}

async function waitForVisibleMonaco(page) {
    await page.waitForSelector('.monaco-editor', { timeout: 45000 })
    await page.waitForFunction(() => {
        return [...document.querySelectorAll('.monaco-editor')].some((editor) => {
            const rect = editor.getBoundingClientRect()
            return rect.width > 260 && rect.height > 180 && rect.right > 0 && rect.bottom > 0
                && rect.left < window.innerWidth && rect.top < window.innerHeight
        })
    }, { timeout: 45000 })
}

async function clickText(page, texts) {
    const clicked = await page.evaluate((candidates) => {
        for (const el of document.querySelectorAll('button,a,[role="button"]')) {
            const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
            if (candidates.includes(text)) {
                el.click()
                return text
            }
        }
        return null
    }, Array.isArray(texts) ? texts : [texts])
    if (!clicked) throw new Error(`未找到可点击文本：${Array.isArray(texts) ? texts.join(', ') : texts}`)
    return clicked
}

async function captureSurface(page, ctx, label, options = {}) {
    await waitForVisibleMonaco(page)
    await ctx.sleep(700)
    const metrics = await page.evaluate(() => {
        const editors = [...document.querySelectorAll('.monaco-editor')]
            .map((editor) => {
                const rect = editor.getBoundingClientRect()
                const style = getComputedStyle(editor)
                return {
                    className: editor.className,
                    bg: style.backgroundColor,
                    color: style.color,
                    rect: {
                        x: Math.round(rect.x),
                        y: Math.round(rect.y),
                        w: Math.round(rect.width),
                        h: Math.round(rect.height),
                    },
                    visible: rect.width > 260 && rect.height > 180 && rect.right > 0 && rect.bottom > 0
                        && rect.left < window.innerWidth && rect.top < window.innerHeight,
                    inFileBrowserWrapper: Boolean(editor.closest('.code-file-browser-monaco')),
                }
            })
        const visible = editors.filter((item) => item.visible)
        const primary = visible[0] || null
        return {
            editorCount: editors.length,
            visibleCount: visible.length,
            primary,
            fileBrowserThemeRoot: Boolean(document.querySelector('[style*="--fb-bg"]')),
            bodyHasCustomThemeName: document.documentElement.outerHTML.includes('code-scalpel-dark')
                || document.documentElement.outerHTML.includes('code-scalpel-light'),
        }
    })
    console.log(label, JSON.stringify(metrics))
    if (!metrics.primary) throw new Error(`${label}: 未找到可见 Monaco`)
    if (!options.allowFileBrowser) {
        if (metrics.primary.inFileBrowserWrapper) throw new Error(`${label}: 错误落入 Code File Browser wrapper`)
        if (metrics.fileBrowserThemeRoot) throw new Error(`${label}: 页面残留 --fb-bg 主题根`)
        if (metrics.bodyHasCustomThemeName) throw new Error(`${label}: DOM 中残留 code-scalpel 自定义主题名`)
        if (metrics.primary.bg === 'rgb(16, 16, 15)' || metrics.primary.bg === 'rgb(251, 250, 247)') {
            throw new Error(`${label}: Monaco 背景疑似继承 Code File Browser branded theme`)
        }
    }
    await ctx.shot(path.join(outDir, `${label}.png`))
}

withPage({ failOnConsoleError: false }, async (page, ctx) => {
    fs.mkdirSync(outDir, { recursive: true })
    const documentId = await pickDocumentId()
    const spaceMarkdownPath = await ensureSpaceMarkdown()

    await page.evaluate(() => {
        localStorage.setItem('files.code-theme', 'dark')
    })
    await ctx.goto(`/codesets/${projectId}/files?path=packages%2Fzod%2Fsrc%2Fv3%2Ftypes.ts&line=120`, 3500)
    await waitForVisibleMonaco(page)
    await captureSurface(page, ctx, 'baseline-file-browser-dark', { allowFileBrowser: true })

    await page.evaluate(() => {
        localStorage.setItem('workbench.draw.viewMode', 'source')
    })
    await ctx.goto('/workbench/draw', 3500)
    await captureSurface(page, ctx, 'draw-source-monaco-after-file-browser-dark')

    await ctx.goto('/skills', 2500)
    await page.waitForSelector('article[role="button"]', { timeout: 45000 })
    await page.click('article[role="button"]')
    await clickText(page, 'JSON')
    await captureSurface(page, ctx, 'skill-json-monaco-after-file-browser-dark')

    await ctx.goto(`/doc-collections/${documentId}`, 2500)
    await clickText(page, ['编辑', 'Edit', '开始撰写', 'Start writing'])
    await captureSurface(page, ctx, 'doc-markdown-monaco-after-file-browser-dark')

    await ctx.goto(`/codesets/${projectId}/space`, 3500)
    const baseName = spaceMarkdownPath.split('/').pop()
    await page.evaluate((name) => {
        const targets = [...document.querySelectorAll('button,a,[role="button"],[data-slot],div')]
        const found = targets.find((el) => (el.textContent || '').trim().includes(name))
        if (found && 'click' in found) found.click()
    }, baseName)
    await clickText(page, '双栏')
    await captureSurface(page, ctx, 'space-markdown-split-monaco-after-file-browser-dark')
})
