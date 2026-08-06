/**
 * T8-B / P01 首页 UI/UX 全项（#1—#8）回归钉子。
 *
 * 覆盖：
 * - 四个真实锚点（#capabilities/#diagrams/#tack/#platform）存在、唯一、且位于
 *   可键盘聚焦（tabIndex=-1）的包装内；
 * - Hero 导航 href 集合收敛于四个真实锚点，无外部 docs 假链接；次 CTA 为
 *   #capabilities，主 CTA 保留 /codesets；
 * - HomeStyles 输出不含远端 @import，且含 prefers-reduced-motion 动画关闭规则；
 * - ScreenshotFrame 迁移 next/image 后的可观察结构/尺寸契约（真实 intrinsic
 *   width/height、sizes、保持 w-full h-auto 与 alt）；
 * - homeTokens 为稳定导出；首页 main 维持亮色基调；
 * - 字体经 next/font/google 在 server 边界自托管，不经客户端 effect/运行时注入。
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next-intl/server', () => ({
    // key 即文案的恒等翻译；raw 返回空数组供 stringList 兜底
    getTranslations: async () => Object.assign((key: string) => key, { raw: () => [] }),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({ t: (key: string) => key, locale: 'en', setLocale: () => undefined }),
}))

import Home from '@/app/page'
import { FONT_BODY, FONT_DISPLAY, FONT_MONO, HomeStyles, homeTokens, ScreenshotFrame } from '@/components/home/shared'

const REAL_ANCHORS = ['capabilities', 'diagrams', 'tack', 'platform'] as const

function homeStylesCss(): string {
    const { container } = render(<HomeStyles />)
    const css = container.querySelector('style')?.innerHTML ?? ''
    cleanup()
    return css
}

afterEach(() => {
    cleanup()
})

describe('P01 #8 锚点可达性', () => {
    it('四个真实锚点存在、唯一，且位于 tabIndex=-1 的可聚焦包装内', async () => {
        render(await Home())
        for (const id of REAL_ANCHORS) {
            expect(document.querySelectorAll(`#${id}`), `#${id} 应唯一（不允许重复 id）`).toHaveLength(1)
            const el = document.getElementById(id)
            expect(el, `#${id} 锚点应存在`).not.toBeNull()
            const region = el!.closest('[tabindex="-1"]') as HTMLElement | null
            expect(region, `#${id} 应位于可键盘聚焦（tabIndex=-1）的包装内`).not.toBeNull()
            region!.focus()
            expect(document.activeElement).toBe(region)
        }
    })
})

describe('P01 #4/#5 导航与 CTA 收敛', () => {
    it('hero 导航 href 只属于四个真实锚点', async () => {
        render(await Home())
        const nav = document.querySelector('header nav') as HTMLElement
        expect(nav).not.toBeNull()
        const hrefs = within(nav)
            .getAllByRole('link')
            .map((a) => a.getAttribute('href'))
        expect(hrefs.length).toBeGreaterThan(0)
        for (const href of hrefs) {
            expect(REAL_ANCHORS.map((a) => `#${a}`), `导航 href ${href} 应为真实锚点`).toContain(href)
        }
    })

    it('header 不存在外部 docs 假链接（无 http 外链、无 target=_blank）', async () => {
        render(await Home())
        const header = document.querySelector('header') as HTMLElement
        const links = within(header).getAllByRole('link')
        expect(links.some((a) => (a.getAttribute('href') ?? '').startsWith('http'))).toBe(false)
        expect(links.some((a) => a.getAttribute('target') === '_blank')).toBe(false)
    })

    it('hero 次 CTA 指向 #capabilities，主 CTA 保留 /codesets', async () => {
        render(await Home())
        const hero = document.getElementById('top') as HTMLElement
        const links = within(hero).getAllByRole('link')
        const hrefs = links.map((a) => a.getAttribute('href'))
        expect(hrefs).toContain('/codesets')
        // mock 翻译下 cta2 文案即 'heroCta2'
        const cta2 = links.find((a) => a.textContent?.includes('heroCta2'))
        expect(cta2, '次 CTA 应存在').toBeDefined()
        expect(cta2!.getAttribute('href')).toBe('#capabilities')
    })
})

describe('P01 #2/#3 HomeStyles 全局 CSS', () => {
    it('不含远端 @import', () => {
        expect(homeStylesCss()).not.toContain('@import')
    })

    it('保留 csFloat/csFloat2 默认动画，并在 reduced-motion 下关闭', () => {
        const css = homeStylesCss()
        expect(css).toContain('@keyframes csFloat')
        expect(css).toContain('@keyframes csFloat2')
        expect(css).toContain('prefers-reduced-motion: reduce')
        expect(css).toMatch(/prefers-reduced-motion:\s*reduce[\s\S]*animation:\s*none\s*!important/)
    })
})

describe('P01 #6 ScreenshotFrame → next/image', () => {
    it('graph.png 按真实 intrinsic 尺寸 2934×1708 渲染，保留 alt/sizes/响应式类', () => {
        render(<ScreenshotFrame src="/homepage-design/graph.png" alt="Knowledge graph" withBar />)
        const img = screen.getByAltText('Knowledge graph')
        expect(img.getAttribute('width')).toBe('2934')
        expect(img.getAttribute('height')).toBe('1708')
        expect(img.getAttribute('sizes')).toBeTruthy()
        expect(img.className).toContain('w-full')
        expect(img.className).toContain('h-auto')
    })

    it('1440×1000 档资产（diagram/skills/studio/market/monitor）渲染正确尺寸', () => {
        render(<ScreenshotFrame src="/homepage-design/diagram.png" alt="Diagrams" />)
        const img = screen.getByAltText('Diagrams')
        expect(img.getAttribute('width')).toBe('1440')
        expect(img.getAttribute('height')).toBe('1000')
    })

    it('profile.png 按 2934×1726 渲染', () => {
        render(<ScreenshotFrame src="/homepage-design/profile.png" alt="Project profile" withBar />)
        const img = screen.getByAltText('Project profile')
        expect(img.getAttribute('width')).toBe('2934')
        expect(img.getAttribute('height')).toBe('1726')
    })

    it('shared.tsx 经 next/image 实现截图（源码静态契约）', () => {
        const src = readFileSync(path.resolve(process.cwd(), 'src/components/home/shared.tsx'), 'utf8')
        expect(src).toContain("from 'next/image'")
    })
})

describe('P01 #1 homeTokens 与亮色基调', () => {
    it('homeTokens 为稳定导出，关键 token 已收敛', () => {
        expect(homeTokens).toBeDefined()
        expect(homeTokens.color.ink).toBe('#16171A')
        expect(homeTokens.color.bodyText).toBe('#5B6169')
        expect(homeTokens.color.accentYellow).toBe('#FFD23F')
        expect(homeTokens.layout.container).toContain('max-w-[1240px]')
        expect(homeTokens.layout.gutterX).toContain('px-10')
        expect(homeTokens.radius.screenshot).toBe(14)
        expect(homeTokens.shadow.screenshot).toContain('rgba(22,23,26,0.14)')
    })

    it('首页 main 维持亮色基调（bg-white，无 dark 类）', async () => {
        render(await Home())
        const main = document.querySelector('main') as HTMLElement
        expect(main.className).toContain('bg-white')
        expect(main.className).not.toContain('dark')
    })
})

describe('P01 #2 字体自托管边界', () => {
    it('layout.tsx 以 next/font/google 提供三种字体，且不是客户端组件', () => {
        const layoutSrc = readFileSync(path.resolve(process.cwd(), 'src/app/layout.tsx'), 'utf8')
        expect(layoutSrc).toContain("from 'next/font/google'")
        expect(layoutSrc).toContain('Space_Grotesk')
        expect(layoutSrc).toContain('Noto_Sans_SC')
        expect(layoutSrc).toContain('JetBrains_Mono')
        expect(layoutSrc).not.toContain("'use client'")
        expect(layoutSrc).not.toContain('useEffect')
    })

    it('FONT_* 常量消费 .cs-font-* 类，类规则引用 --font-* 变量', () => {
        expect(FONT_BODY).toBe('cs-font-body')
        expect(FONT_DISPLAY).toBe('cs-font-display')
        expect(FONT_MONO).toBe('cs-font-mono')
        const css = homeStylesCss()
        expect(css).toContain('var(--font-space-grotesk)')
        expect(css).toContain('var(--font-noto-sans-sc)')
        expect(css).toContain('var(--font-jetbrains-mono)')
    })

    it('字体实现不经客户端 effect / 运行时注入', () => {
        const sharedSrc = readFileSync(path.resolve(process.cwd(), 'src/components/home/shared.tsx'), 'utf8')
        expect(sharedSrc).not.toContain('useEffect')
        expect(sharedSrc).not.toContain("'use client'")
    })
})
