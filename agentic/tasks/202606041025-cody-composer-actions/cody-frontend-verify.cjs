const { withPage, sleep } = require('../../../.agents/skills/frontend-verify/verify.cjs')

const out = '/tmp/cody-composer-actions.png'

function includesAny(text, needles) {
    return needles.some((needle) => text.includes(needle))
}

async function visibleSummary(page) {
    return page.evaluate(() => {
        const visible = (el) => {
            const r = el.getBoundingClientRect()
            const style = window.getComputedStyle(el)
            return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'
        }
        const buttons = Array.from(document.querySelectorAll('button'))
            .filter(visible)
            .map((button) => ({
                text: (button.textContent || '').trim(),
                aria: button.getAttribute('aria-label') || '',
                title: button.getAttribute('title') || '',
                disabled: button.disabled,
            }))
        const textareas = Array.from(document.querySelectorAll('textarea'))
            .filter(visible)
            .map((textarea) => ({
                placeholder: textarea.getAttribute('placeholder') || '',
                value: textarea.value,
                rect: (() => {
                    const r = textarea.getBoundingClientRect()
                    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
                })(),
            }))
        return {
            buttons,
            textareas,
            bodyText: document.body.textContent || '',
        }
    })
}

function hasButton(summary, labels) {
    return summary.buttons.some((button) =>
        includesAny(`${button.text}\n${button.aria}\n${button.title}`, labels),
    )
}

function assert(condition, message, details) {
    if (!condition) {
        const suffix = details ? `\n${JSON.stringify(details, null, 2)}` : ''
        throw new Error(`${message}${suffix}`)
    }
}

async function focusFirstTextarea(page) {
    await page.evaluate(() => {
        const textarea = Array.from(document.querySelectorAll('textarea')).find((el) => {
            const r = el.getBoundingClientRect()
            return r.width > 0 && r.height > 0
        })
        if (!textarea) throw new Error('no visible textarea')
        textarea.focus()
    })
}

async function clearFirstTextarea(page) {
    await focusFirstTextarea(page)
    await page.keyboard.down('Control')
    await page.keyboard.press('A')
    await page.keyboard.up('Control')
    await page.keyboard.press('Backspace')
}

withPage({ auth: true }, async (page, ctx) => {
    await ctx.goto('/', 1200)

    await page.click('button[aria-label="Summon Cody"], button[aria-label="唤出 Cody"]')
    await sleep(900)
    let summary = await visibleSummary(page)
    assert(summary.textareas.length >= 1, 'bar should render shared Composer textarea', summary)
    assert(hasButton(summary, ['New chat', '新对话']), 'bar should expose new chat', summary.buttons)
    assert(hasButton(summary, ['Copy conversation', '复制整段对话']), 'bar should expose copy conversation', summary.buttons)

    await clearFirstTextarea(page)
    await page.keyboard.type('/')
    await sleep(900)
    summary = await visibleSummary(page)
    assert(
        includesAny(summary.bodyText, ['Built-in', '内置', '/clear', 'Clear the conversation', '清空当前对话']),
        'slash trigger should render command popover',
        { bodyText: summary.bodyText.slice(0, 2500) },
    )

    await clearFirstTextarea(page)
    await page.keyboard.type('@')
    await sleep(900)
    summary = await visibleSummary(page)
    assert(
        includesAny(summary.bodyText, ['Browse all', '浏览全部', 'No matching resources', '没有匹配的资源', 'Loading', '加载中']),
        'at trigger should render reference popover',
        { bodyText: summary.bodyText.slice(0, 2500) },
    )
    await clearFirstTextarea(page)

    await page.click('button[aria-label="Expand Cody"], button[aria-label="展开 Cody"]')
    await sleep(900)
    summary = await visibleSummary(page)
    assert(summary.textareas.length >= 1, 'panel should render Composer textarea', summary)
    assert(hasButton(summary, ['New chat', '新对话']), 'panel should expose new chat', summary.buttons)
    assert(hasButton(summary, ['Copy conversation', '复制整段对话']), 'panel should expose copy conversation', summary.buttons)

    await page.click('button[aria-label="Fullscreen"], button[aria-label="全屏"]')
    await sleep(1200)
    summary = await visibleSummary(page)
    assert(summary.textareas.length >= 1, 'fullscreen should render Composer textarea', summary)
    assert(hasButton(summary, ['New chat', '新对话']), 'fullscreen should expose new chat', summary.buttons)
    assert(hasButton(summary, ['Copy conversation', '复制整段对话']), 'fullscreen should expose copy conversation', summary.buttons)
    assert(hasButton(summary, ['Exit fullscreen', '退出全屏']), 'fullscreen should expose exit fullscreen', summary.buttons)

    await ctx.shot(out)
    console.log('CODY_VERIFY:', JSON.stringify({
        screenshot: out,
        textareaCount: summary.textareas.length,
        newChatButtons: summary.buttons.filter((button) =>
            includesAny(`${button.text}\n${button.aria}\n${button.title}`, ['New chat', '新对话']),
        ).length,
        copyConversationButtons: summary.buttons.filter((button) =>
            includesAny(`${button.text}\n${button.aria}\n${button.title}`, ['Copy conversation', '复制整段对话']),
        ).length,
    }))
})
