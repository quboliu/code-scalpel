#!/usr/bin/env node

const path = require('path')
const { withPage, sleep } = require(path.resolve(
    __dirname,
    '../../../.agents/skills/frontend-verify/verify.cjs',
))

const shotSuffix = process.env.CS_SHOT_SUFFIX || 'before'
const targetName = process.env.CS_DIAGRAM_NAME || '未命名图'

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

async function clickButtonContaining(page, text, eventName = 'click') {
    return page.evaluate((needle, eventName) => {
        const buttons = [...document.querySelectorAll('button')]
        const btn = buttons.find((b) => (b.textContent || '').includes(needle))
        if (!btn) return false
        if (eventName === 'mousedown') {
            btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
        } else {
            btn.click()
        }
        return true
    }, text, eventName)
}

async function main() {
    const imageResponses = []
    await withPage({ failOnConsoleError: false }, async (page, ctx) => {
        page.on('response', async (res) => {
            const req = res.request()
            if (req.resourceType() === 'image') {
                imageResponses.push({ status: res.status(), url: res.url() })
            }
        })
        await ctx.goto('/codesets', 1500)
        await openCodyPanel(page)
        const focused = await focusComposerTextarea(page)
        if (!focused) throw new Error('composer textarea not found')
        await page.keyboard.type('@')
        await sleep(1200)
        const browseClicked = await clickButtonContaining(page, 'Browse all', 'mousedown')
        if (!browseClicked) throw new Error('Browse all button not found')
        await sleep(700)
        const diagramTabClicked = await clickButtonContaining(page, 'Diagram set')
        if (!diagramTabClicked) throw new Error('Diagram set tab not found')
        await sleep(1400)
        const targetClicked = await clickButtonContaining(page, targetName)
        if (!targetClicked) throw new Error(`diagram row not found: ${targetName}`)
        await sleep(1200)

        const shotPath = `/tmp/composer-diagram-preview-${shotSuffix}.png`
        await page.screenshot({ path: shotPath })
        const dom = await page.evaluate(() => {
            const overlays = [...document.querySelectorAll('div.fixed.inset-0')]
            const overlay = overlays[overlays.length - 1]
            const images = [...(overlay || document).querySelectorAll('img')].map((img) => {
                const r = img.getBoundingClientRect()
                return {
                    alt: img.getAttribute('alt') || '',
                    src: img.getAttribute('src') || '',
                    currentSrc: img.currentSrc || '',
                    complete: img.complete,
                    naturalWidth: img.naturalWidth,
                    naturalHeight: img.naturalHeight,
                    rect: {
                        x: Math.round(r.x),
                        y: Math.round(r.y),
                        w: Math.round(r.width),
                        h: Math.round(r.height),
                    },
                }
            })
            const buttons = [...(overlay || document).querySelectorAll('button')].map((b) =>
                (b.textContent || '').replace(/\s+/g, ' ').trim(),
            )
            const pre = [...(overlay || document).querySelectorAll('pre')].map((el) =>
                (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 400),
            )
            return {
                overlayFound: Boolean(overlay),
                images,
                brokenImages: images.filter((img) => img.complete && img.naturalWidth === 0),
                buttonSample: buttons.slice(0, 20),
                pre,
            }
        })
        console.log('SHOT:', shotPath)
        console.log('DOM:', JSON.stringify(dom, null, 2))
        console.log('IMAGE_RESPONSES:', JSON.stringify(imageResponses, null, 2))
    })
}

main().catch((err) => {
    console.error('ERR:', err.message)
    process.exit(2)
})
