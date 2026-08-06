#!/usr/bin/env node

const path = require('path')
const { withPage, getToken, API_URL, sleep } = require(path.resolve(
    __dirname,
    '../../../.agents/skills/frontend-verify/verify.cjs',
))

const shotSuffix = process.env.CS_SHOT_SUFFIX || 'before'

async function apiGet(token, pathname) {
    const res = await fetch(`${API_URL}${pathname}`, {
        headers: { Authorization: `Bearer ${token}` },
    })
    const json = await res.json().catch(() => ({}))
    return { status: res.status, json }
}

function listSummary(kind, result) {
    const json = result.json || {}
    const rows =
        json.projects ||
        json.items ||
        json.documents ||
        json.templates ||
        json.paradigms ||
        []
    return {
        kind,
        status: result.status,
        total: json.total ?? rows.length,
        count: rows.length,
        first: rows.slice(0, 5).map((row) => row.name || row.title || row.template_name || row.slug || row.id),
    }
}

async function collectApiSummaries(token) {
    const endpoints = [
        ['codeset', '/projects?scope=mine&page_size=8'],
        ['diagram_set', '/diagrams?scope=mine&page_size=8'],
        ['diagram_set_builtin', '/diagrams?scope=public&source_kind=builtin&page_size=8'],
        ['document', '/documents?scope=mine&page_size=8'],
        ['file', '/space/my-files?kinds=markdown&page_size=8'],
        ['writing_paradigm', '/doc-creation/templates?scope=mine&page_size=8'],
        ['diagram_paradigm', '/diagram-paradigms?scope=mine&page_size=8'],
    ]
    const pairs = await Promise.all(endpoints.map(async ([kind, url]) => [kind, await apiGet(token, url)]))
    return pairs.map(([kind, result]) => listSummary(kind, result))
}

async function openCodyPanel(page) {
    await page.keyboard.down('Control')
    await page.keyboard.press('Backquote')
    await page.keyboard.up('Control')
    await sleep(900)
    await page.keyboard.press('Enter')
    await sleep(900)
}

async function focusComposerTextarea(page) {
    return page.evaluate(() => {
        const visible = [...document.querySelectorAll('textarea')].filter((el) => {
            const r = el.getBoundingClientRect()
            const style = window.getComputedStyle(el)
            return r.width > 100 && r.height > 20 && style.visibility !== 'hidden' && style.display !== 'none'
        })
        const el = visible[visible.length - 1]
        if (!el) return false
        el.focus()
        el.value = ''
        el.dispatchEvent(new Event('input', { bubbles: true }))
        return true
    })
}

async function typeTriggerAndMeasure(page, trigger, shotPath) {
    const requestLog = []
    const onResponse = async (res) => {
        const url = res.url()
        if (
            url.includes('/api/v1/projects') ||
            url.includes('/api/v1/diagrams') ||
            url.includes('/api/v1/documents') ||
            url.includes('/api/v1/space/my-files') ||
            url.includes('/api/v1/doc-creation/templates') ||
            url.includes('/api/v1/diagram-paradigms') ||
            url.includes('/api/v1/agent/skills')
        ) {
            requestLog.push({ status: res.status(), url: url.replace(/([?&])[^=]+token[^&]*/gi, '$1token=redacted') })
        }
    }
    page.on('response', onResponse)
    try {
        const focused = await focusComposerTextarea(page)
        if (!focused) throw new Error('composer textarea not found')
        await page.keyboard.type(trigger)
        await sleep(trigger === '@' ? 1400 : 900)
        await page.screenshot({ path: shotPath })
        const dom = await page.evaluate(() => {
            const popovers = [...document.querySelectorAll('div')].filter((el) => {
                const cls = String(el.getAttribute('class') || '')
                return cls.includes('bottom-full') && cls.includes('max-h-72')
            })
            const pop = popovers[popovers.length - 1]
            if (!pop) return { found: false }
            const rect = pop.getBoundingClientRect()
            const style = window.getComputedStyle(pop)
            const rows = [...pop.querySelectorAll('button')].map((button) => {
                const spans = [...button.querySelectorAll('span')].map((s) => (s.textContent || '').trim()).filter(Boolean)
                const r = button.getBoundingClientRect()
                return {
                    text: (button.textContent || '').replace(/\s+/g, ' ').trim(),
                    spans,
                    x: Math.round(r.x),
                    y: Math.round(r.y),
                    w: Math.round(r.width),
                    h: Math.round(r.height),
                }
            })
            const behindTexts = [...document.querySelectorAll('p, h1, h2, h3, li, div')].filter((el) => {
                if (pop.contains(el)) return false
                const text = (el.textContent || '').trim()
                if (!text) return false
                const r = el.getBoundingClientRect()
                return r.width > 0 && r.height > 0 && r.bottom >= rect.top && r.top <= rect.bottom && r.right >= rect.left && r.left <= rect.right
            }).slice(0, 20).map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120))
            return {
                found: true,
                rect: {
                    x: Math.round(rect.x),
                    y: Math.round(rect.y),
                    w: Math.round(rect.width),
                    h: Math.round(rect.height),
                },
                style: {
                    backgroundColor: style.backgroundColor,
                    opacity: style.opacity,
                    zIndex: style.zIndex,
                    overflowY: style.overflowY,
                },
                rowCount: rows.length,
                rows: rows.slice(0, 30),
                overlappingBehindTextCount: behindTexts.length,
                behindTexts,
            }
        })
        return { trigger, shotPath, dom, requests: requestLog }
    } finally {
        page.off('response', onResponse)
    }
}

async function main() {
    const token = await getToken()
    const apiSummaries = await collectApiSummaries(token)
    console.log('API_SUMMARIES:', JSON.stringify(apiSummaries, null, 2))
    const fileQuery = (apiSummaries.find((x) => x.kind === 'file')?.first?.[0] || '').replace(/\.md$/i, '')
    const builtinDiagramQuery = apiSummaries.find((x) => x.kind === 'diagram_set_builtin')?.first?.[0] || ''

    await withPage({ failOnConsoleError: false }, async (page, ctx) => {
        await ctx.goto('/codesets', 1500)
        await openCodyPanel(page)
        const slash = await typeTriggerAndMeasure(page, '/', `/tmp/composer-slash-${shotSuffix}.png`)
        console.log('SLASH_DOM:', JSON.stringify(slash, null, 2))
        const at = await typeTriggerAndMeasure(page, '@', `/tmp/composer-at-${shotSuffix}.png`)
        console.log('AT_DOM:', JSON.stringify(at, null, 2))
        const shots = [slash.shotPath, at.shotPath]
        if (fileQuery) {
            const fileAt = await typeTriggerAndMeasure(page, `@${fileQuery}`, `/tmp/composer-at-file-${shotSuffix}.png`)
            console.log('AT_FILE_DOM:', JSON.stringify(fileAt, null, 2))
            shots.push(fileAt.shotPath)
        }
        if (builtinDiagramQuery) {
            const builtinAt = await typeTriggerAndMeasure(
                page,
                `@${builtinDiagramQuery}`,
                `/tmp/composer-at-builtin-diagram-${shotSuffix}.png`,
            )
            console.log('AT_BUILTIN_DIAGRAM_DOM:', JSON.stringify(builtinAt, null, 2))
            shots.push(builtinAt.shotPath)
        }
        console.log('SHOTS:', JSON.stringify(shots))
    })
}

main().catch((err) => {
    console.error('ERR:', err.message)
    process.exit(2)
})
