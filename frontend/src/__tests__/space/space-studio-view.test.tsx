import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { ParadigmPeekProvider } from '@/components/paradigms/ParadigmPeekDrawer'
import { I18nProvider } from '@/lib/i18n'
import zhMessages from '../../../messages/zh.json'

/**
 * T5-D Space 只读页钉子：
 *  - 只读信息条走 messages i18n 文案（非 zh ? ... : ... 内联）。
 *  - Lexicon 触发器迁入 StudioShell toolbarActions，带 aria-pressed / aria-controls。
 *  - 桌面：trigger 打开/关闭右侧 Lexicon panel（aside#space-lexicon-panel）。
 *  - 窄屏（matchMedia stub）：trigger 仍在工具条可达，Lexicon 经 ResponsivePaneDrawer
 *    （Radix dialog）呈现。
 */

const { lexiconList } = vi.hoisted(() => ({
    lexiconList: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@/lib/studio/getStore', () => ({
    getStudioStore: () => ({
        tree: vi.fn().mockResolvedValue([]),
        getContent: vi.fn().mockResolvedValue(''),
        saveContent: vi.fn().mockResolvedValue(undefined),
        createDraft: vi.fn(),
        createFolder: vi.fn(),
        rename: vi.fn(),
        remove: vi.fn(),
        move: vi.fn(),
    }),
}))

vi.mock('@/lib/studio/capabilities', () => ({
    fetchStudioVisionCapability: vi.fn().mockResolvedValue({ available: false }),
    NO_VISION_NOTICE: 'no-vision',
}))

vi.mock('@/lib/api', () => ({
    api: {
        lexicon: { list: (...args: unknown[]) => lexiconList(...args) },
    },
}))

vi.mock('sonner', () => ({
    toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
}))

/** jsdom 无 matchMedia：按测试需要注入窄屏/桌面实现。 */
function stubMatchMedia(narrow: boolean) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: narrow,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
    }))
}

// jsdom 无 ResizeObserver（react-resizable-panels 需要）：补空实现以走真实 Group 渲染路径。
if (typeof window.ResizeObserver !== 'function') {
    window.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver
}

import { SpaceStudioView } from '@/app/(dashboard)/codesets/[id]/space/_components/SpaceStudioView'

function renderView() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(
        <NextIntlClientProvider locale="zh" messages={zhMessages as unknown as AbstractIntlMessages}>
            <I18nProvider>
                <QueryClientProvider client={queryClient}>
                    <ParadigmPeekProvider>
                        <SpaceStudioView projectId="proj-1" />
                    </ParadigmPeekProvider>
                </QueryClientProvider>
            </I18nProvider>
        </NextIntlClientProvider>,
    )
}

beforeEach(() => {
    lexiconList.mockReset().mockResolvedValue({ terms: [], total: 0, facets: { domains: [], scopes: [] } })
    stubMatchMedia(false)
})

describe('T5-D Space 只读信息条', () => {
    it('信息条使用 messages i18n 文案（zh）', async () => {
        renderView()
        const bar = await screen.findByTestId('space-readonly-bar')
        expect(bar.textContent).toContain('项目空间 · 只读预览')
        expect(bar.textContent).toContain('上传与删除仍是 Space 管理动作；内容编辑请在 Studio 中进行。')
    })
})

describe('T5-D Lexicon 触发器（toolbarActions，桌面）', () => {
    it('trigger 位于 StudioShell toolbarActions 槽内，带 aria-pressed / aria-controls / 可访问名', async () => {
        renderView()
        const slot = await screen.findByTestId('studio-toolbar-actions')
        const toggle = within(slot).getByTestId('space-lexicon-toggle')
        expect(toggle.getAttribute('aria-pressed')).toBe('false')
        expect(toggle.getAttribute('aria-controls')).toBe('space-lexicon-panel')
        expect(toggle.getAttribute('aria-label')).toBe('切换 Lexicon 面板')
    })

    it('点击 trigger 打开/关闭桌面 Lexicon panel（aside#space-lexicon-panel）', async () => {
        const { container } = renderView()
        const toggle = await screen.findByTestId('space-lexicon-toggle')
        expect(container.querySelector('#space-lexicon-panel')).toBeNull()

        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-pressed')).toBe('true')
        const panel = container.querySelector('#space-lexicon-panel')
        expect(panel).not.toBeNull()
        // 窄屏抽屉不应同时在场。
        expect(screen.queryByRole('dialog')).toBeNull()

        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-pressed')).toBe('false')
        expect(container.querySelector('#space-lexicon-panel')).toBeNull()
    })
})

describe('T5-D Lexicon 窄屏抽屉', () => {
    it('窄屏：trigger 仍在工具条可达，点击后 Lexicon 经 dialog/drawer 呈现', async () => {
        stubMatchMedia(true)
        const { unmount } = renderView()
        // 窄屏工具条（非资产抽屉内）承载 trigger。
        const slot = await screen.findByTestId('studio-toolbar-actions')
        const toggle = within(slot).getByTestId('space-lexicon-toggle')

        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-pressed')).toBe('true')
        const dialog = await screen.findByRole('dialog')
        expect(dialog.textContent).toContain('Lexicon')
        // 抽屉内复用同一面板内容（词条类型分段开关）。
        expect(within(dialog).getByText('概念')).toBeTruthy()
        // Radix restores focus on the next tick. Let the dialog finish in its own jsdom realm.
        const focusRestored = new Promise<void>(resolve =>
            dialog.addEventListener('focusScope.autoFocusOnUnmount', () => resolve(), { once: true }),
        )
        unmount()
        await focusRestored
    })
})
