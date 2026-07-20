import type { ReactElement } from 'react'
import { render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { AbstractIntlMessages } from 'next-intl'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DisabledModuleNotice } from '@/platform/modules/disabled-module-notice'
import ModuleDisabledPage from '@/app/(dashboard)/module-disabled/page'
import { I18nProvider } from '@/lib/i18n'
import enMessages from '../../../messages/en.json'
import zhMessages from '../../../messages/zh.json'
import jaMessages from '../../../messages/ja.json'
import koMessages from '../../../messages/ko.json'
import ruMessages from '../../../messages/ru.json'
import zhTwMessages from '../../../messages/zh-TW.json'

// server page 依赖注册表；这里只钉「查到 / 查不到」两种行为，不引入真实模块清单。
vi.mock('@/platform/modules/registry', () => ({
    getModuleById: vi.fn((id: string) => (id === 'market' ? { id: 'market', labelKey: 'nav.market' } : undefined)),
}))

// I18nProvider 内部调用 useRouter()；按仓库既有模式（src/__tests__/tasks/services-i18n.test.tsx）
// 保留 actual exports、只替换 useRouter，避免 jsdom 下 "expected app router to be mounted"。
// 不得 mock @/lib/i18n —— 本测试必须真实验证六语言 messages 与 ICU interpolation。
vi.mock('next/navigation', async () => {
    const actual = await vi.importActual<typeof import('next/navigation')>('next/navigation')
    return {
        ...actual,
        useRouter: () => ({
            refresh: vi.fn(),
            push: vi.fn(),
            replace: vi.fn(),
            prefetch: vi.fn(),
        }),
    }
})

type Messages = typeof enMessages

const LOCALES = ['en', 'zh', 'ja', 'ko', 'ru', 'zh-TW'] as const

const messagesByLocale: Record<(typeof LOCALES)[number], Messages> = {
    en: enMessages,
    zh: zhMessages as unknown as Messages,
    ja: jaMessages as unknown as Messages,
    ko: koMessages as unknown as Messages,
    ru: ruMessages as unknown as Messages,
    'zh-TW': zhTwMessages as unknown as Messages,
}

function renderWithLocale(locale: (typeof LOCALES)[number], ui: ReactElement) {
    return render(
        <NextIntlClientProvider locale={locale} messages={messagesByLocale[locale] as unknown as AbstractIntlMessages}>
            <I18nProvider>{ui}</I18nProvider>
        </NextIntlClientProvider>,
    )
}

afterEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
})

describe('moduleDisabled 文案：六语言 key 存在且结构对称', () => {
    it('moduleDisabled.* 六语言齐全、key 集与 en 对称、值非空', () => {
        const expectedKeys = Object.keys(messagesByLocale.en.moduleDisabled).sort()
        for (const locale of LOCALES) {
            const block = messagesByLocale[locale].moduleDisabled
            expect(block, `${locale} 缺 moduleDisabled 块`).toBeTruthy()
            expect(Object.keys(block).sort(), `${locale} 的 moduleDisabled key 集应与 en 对称`).toEqual(expectedKeys)
            for (const [key, value] of Object.entries(block)) {
                expect(typeof value, `${locale}.moduleDisabled.${key} 应为字符串`).toBe('string')
                expect((value as string).length, `${locale}.moduleDisabled.${key} 不应为空`).toBeGreaterThan(0)
            }
            expect(messagesByLocale[locale].paradigms?.moduleLabel, `${locale} 缺 paradigms.moduleLabel`).toBeTruthy()
        }
    })

    it('ja/ko/ru/zh-TW 不落原始 key / 英文占位', () => {
        for (const locale of ['ja', 'ko', 'ru', 'zh-TW'] as const) {
            const block = messagesByLocale[locale].moduleDisabled
            expect(block.title, `${locale} title 不应是英文占位`).not.toBe(messagesByLocale.en.moduleDisabled.title)
            expect(block.description, `${locale} description 不应是英文占位`).not.toBe(
                messagesByLocale.en.moduleDisabled.description,
            )
            expect(block.backToCodesets, `${locale} backToCodesets 不应是英文占位`).not.toBe(
                messagesByLocale.en.moduleDisabled.backToCodesets,
            )
        }
    })
})

describe('DisabledModuleNotice 渲染', () => {
    it('英文：标题、功能开关说明、原请求路径、主次动作', () => {
        renderWithLocale('en', <DisabledModuleNotice labelKey="nav.market" from="/market" />)

        expect(screen.getByRole('heading', { level: 1, name: 'Module disabled' })).toBeTruthy()
        // 说明要点明：被部署功能开关关闭 + 需联系管理员/部署方
        expect(screen.getByText(/Market is currently disabled by a deployment feature flag/)).toBeTruthy()
        expect(screen.getByText(/Contact your administrator/)).toBeTruthy()
        // 原请求路径展示归一后的 from
        expect(screen.getByText(/Requested path: \/market/)).toBeTruthy()
        // 主 CTA → /codesets；重试 → 安全 from；次链接 → /
        expect(screen.getByRole('link', { name: 'Back to codesets' }).getAttribute('href')).toBe('/codesets')
        expect(screen.getByRole('link', { name: 'Retry access' }).getAttribute('href')).toBe('/market')
        expect(screen.getByRole('link', { name: 'Back to marketing home' }).getAttribute('href')).toBe('/')
    })

    it('中文：标题、说明与主次动作', () => {
        renderWithLocale('zh', <DisabledModuleNotice from="/diagram-sets" />)

        expect(screen.getByRole('heading', { level: 1, name: '模块未启用' })).toBeTruthy()
        expect(screen.getByText(/当前被部署功能开关关闭/)).toBeTruthy()
        expect(screen.getByText(/请联系管理员或部署方/)).toBeTruthy()
        expect(screen.getByText(/原请求路径：\/diagram-sets/)).toBeTruthy()
        expect(screen.getByRole('link', { name: '返回代码集' }).getAttribute('href')).toBe('/codesets')
        expect(screen.getByRole('link', { name: '重试访问' }).getAttribute('href')).toBe('/diagram-sets')
        expect(screen.getByRole('link', { name: '返回营销首页' }).getAttribute('href')).toBe('/')
    })

    it('无 labelKey 时展示通用模块名', () => {
        renderWithLocale('en', <DisabledModuleNotice />)
        expect(screen.getByText(/This module is currently disabled/)).toBeTruthy()
    })
})

describe('/module-disabled server page 参数处理', () => {
    function renderPage(searchParams?: { module?: string | string[]; from?: string | string[] }) {
        return renderWithLocale('en', <ModuleDisabledPage searchParams={searchParams} />)
    }

    it('非法 module：不崩溃、展示通用模块名、console.warn 一次', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        renderPage({ module: 'no-such-module', from: '/market' })
        expect(screen.getByText(/This module is currently disabled/)).toBeTruthy()
        expect(warn).toHaveBeenCalledTimes(1)
        expect(String(warn.mock.calls[0]?.[0])).toContain('no-such-module')
    })

    it('正常缺省（无 module 参数）：不 warn', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        renderPage({ from: '/market' })
        expect(warn).not.toHaveBeenCalled()
    })

    it('合法 module：用注册表 labelKey 渲染，不 warn', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        renderPage({ module: 'market', from: '/market' })
        expect(screen.getByText(/Market is currently disabled/)).toBeTruthy()
        expect(warn).not.toHaveBeenCalled()
    })

    it('query 数组形参取首值：module 取首个、from 取首个，不 warn', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        renderPage({ module: ['market', 'no-such-module'], from: ['/market', 'https://attacker.example'] })
        expect(screen.getByText(/Market is currently disabled/)).toBeTruthy()
        expect(screen.getByRole('link', { name: 'Retry access' }).getAttribute('href')).toBe('/market')
        expect(warn).not.toHaveBeenCalled()
    })

    it('合法站内 from 原样保留（正向用例）', () => {
        renderPage({ module: 'market', from: '/doc-collections/42?mode=edit' })
        expect(screen.getByRole('link', { name: 'Retry access' }).getAttribute('href')).toBe(
            '/doc-collections/42?mode=edit',
        )
        expect(screen.getByText(/Requested path: \/doc-collections\/42\?mode=edit/)).toBeTruthy()
    })

    // 评审要求的四族攻击值：外站 https、协议相对 //、反斜杠 /\、伪协议 javascript:。
    // 每一族都必须回退 /codesets（显示与重试 href 一致），且攻击者原文不出现在 DOM。
    const attackFromValues = [
        'https://attacker.example/pwned',
        '//attacker.example',
        '/\\attacker.example',
        'javascript:alert(document.domain)',
    ]

    it.each(attackFromValues)('攻击者 from `%s` 归一回退 /codesets，原文不上页面', (from) => {
        renderPage({ module: 'market', from })
        expect(screen.getByRole('link', { name: 'Retry access' }).getAttribute('href')).toBe('/codesets')
        expect(screen.getByText(/Requested path: \/codesets/)).toBeTruthy()
        expect(document.body.textContent ?? '').not.toContain(from)
    })
})
