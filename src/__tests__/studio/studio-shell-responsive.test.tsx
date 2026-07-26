import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { ParadigmPeekProvider } from '@/components/paradigms/ParadigmPeekDrawer'
import { I18nProvider } from '@/lib/i18n'
import zhMessages from '../../../messages/zh.json'

/**
 * T5-B（P27 壳结构）钉子：
 *  - <lg 窄屏：单栏画布 + 底部 tab bar（资产/画布/AI），hideAi 时无 AI tab/抽屉入口。
 *  - hideAi=true 不请求 fetchStudioVisionCapability；hideAi=false 保持原请求行为。
 *  - 深链失效（?doc=<不存在的 id>）树加载后 toast 一次且仅一次；有效深链照旧选中。
 *  - 桌面 resizable 布局经 task-specific key 读写 localStorage，fail-open。
 */

const { fetchVision, toastError } = vi.hoisted(() => ({
    fetchVision: vi.fn(),
    toastError: vi.fn(),
}))

let mockNodes: unknown[] = []
let mockSearchParams = new URLSearchParams()

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
    useSearchParams: () => mockSearchParams,
}))

vi.mock('@/lib/studio/getStore', () => ({
    getStudioStore: () => ({
        tree: vi.fn().mockImplementation(() => Promise.resolve(mockNodes)),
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
    fetchStudioVisionCapability: (...args: unknown[]) => fetchVision(...args),
    NO_VISION_NOTICE: 'no-vision',
}))

vi.mock('sonner', () => ({
    toast: {
        error: (...args: unknown[]) => toastError(...args),
        success: vi.fn(),
        info: vi.fn(),
        warning: vi.fn(),
    },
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

function renderShell(props: Record<string, unknown> = {}) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(
        <NextIntlClientProvider locale="zh" messages={zhMessages as unknown as AbstractIntlMessages}>
            <I18nProvider>
                <QueryClientProvider client={queryClient}>
                    <ParadigmPeekProvider>
                        <ShellUnderTest {...props} />
                    </ParadigmPeekProvider>
                </QueryClientProvider>
            </I18nProvider>
        </NextIntlClientProvider>,
    )
}

// StudioShell 经 vi.mock 后静态 import 即可（mock 在模块加载前生效）。
import StudioShell, {
    STUDIO_SHELL_LAYOUT_KEY,
    STUDIO_SHELL_LAYOUT_KEY_NO_AI,
    readStudioShellLayout,
    writeStudioShellLayout,
} from '@/components/studio/StudioShell'

const ShellUnderTest = StudioShell as React.ComponentType<Record<string, unknown>>

beforeEach(() => {
    fetchVision.mockReset().mockResolvedValue({ available: false })
    toastError.mockClear()
    mockNodes = []
    mockSearchParams = new URLSearchParams()
    window.localStorage.clear()
    stubMatchMedia(false)
})

describe('T5-B 窄屏壳结构（<lg 底部 tab bar）', () => {
    it('窄屏渲染底部 tab bar：资产/画布/AI 三个入口，点击资产打开 T5-A 抽屉', async () => {
        stubMatchMedia(true)
        renderShell({ lockScope: true })

        expect(await screen.findByTestId('studio-mobile-tabbar')).toBeTruthy()
        expect(screen.getByTestId('studio-mobile-tab-assets')).toBeTruthy()
        expect(screen.getByTestId('studio-mobile-tab-canvas')).toBeTruthy()
        expect(screen.getByTestId('studio-mobile-tab-ai')).toBeTruthy()

        fireEvent.click(screen.getByTestId('studio-mobile-tab-assets'))
        // 抽屉是 Radix Dialog：overlay/ESC/focus trap 全部来自 T5-A ResponsivePaneDrawer。
        const dialog = await screen.findByRole('dialog')
        expect(dialog.textContent).toContain('资产')
    })

    it('hideAi=true：不出现 AI tab，也没有 AI 抽屉入口', async () => {
        stubMatchMedia(true)
        renderShell({ lockScope: true, hideAi: true })

        expect(await screen.findByTestId('studio-mobile-tabbar')).toBeTruthy()
        expect(screen.getByTestId('studio-mobile-tab-assets')).toBeTruthy()
        expect(screen.getByTestId('studio-mobile-tab-canvas')).toBeTruthy()
        expect(screen.queryByTestId('studio-mobile-tab-ai')).toBeNull()
    })
})

describe('T5-B hideAi 跳过 vision capability', () => {
    it('hideAi=true 不调用 fetchStudioVisionCapability', async () => {
        renderShell({ lockScope: true, hideAi: true })
        expect(await screen.findByTestId('studio-shell')).toBeTruthy()
        await new Promise((r) => setTimeout(r, 50))
        expect(fetchVision).not.toHaveBeenCalled()
    })

    it('hideAi=false 保持原行为：调用 fetchStudioVisionCapability', async () => {
        renderShell({ lockScope: true })
        await waitFor(() => expect(fetchVision).toHaveBeenCalledTimes(1))
    })
})

describe('T5-B 深链失效 toast', () => {
    it('有效深链 ?doc=<存在的 id>：目标被选中，不弹 toast', async () => {
        mockNodes = [{ id: 'doc-1', parentId: null, kind: 'document', name: 'note.md', updatedAt: '', sortOrder: 0 }]
        mockSearchParams = new URLSearchParams('doc=doc-1')
        renderShell({ enableDeepLink: true, lockScope: true })

        const path = await screen.findByTestId('studio-selected-path')
        await waitFor(() => expect(path.getAttribute('data-selected-id')).toBe('doc-1'))
        expect(toastError).not.toHaveBeenCalled()
    })

    it('失效深链 ?doc=<不存在的 id>：toast 一次且仅一次，不选中任何文件', async () => {
        mockNodes = [{ id: 'doc-1', parentId: null, kind: 'document', name: 'note.md', updatedAt: '', sortOrder: 0 }]
        mockSearchParams = new URLSearchParams('doc=ghost-id')
        renderShell({ enableDeepLink: true, lockScope: true })

        await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1))
        expect(toastError).toHaveBeenCalledWith('找不到链接指向的文件，可能已被移动或删除。')
        // 稳定后不重复吐司（pending 深链消费一次即清空）。
        await new Promise((r) => setTimeout(r, 100))
        expect(toastError).toHaveBeenCalledTimes(1)
        expect(screen.queryByTestId('studio-selected-path')).toBeNull()
    })
})

describe('T5-D toolbarActions 扩展槽', () => {
    const action = <button type="button" data-testid="tb-action">Lexicon</button>

    it('桌面：toolbarActions 渲染在资产区 header 的工具槽内', async () => {
        renderShell({ lockScope: true, toolbarActions: action })
        expect(await screen.findByTestId('studio-desktop-panels')).toBeTruthy()
        const slot = screen.getByTestId('studio-toolbar-actions')
        expect(within(slot).getByTestId('tb-action')).toBeTruthy()
    })

    it('窄屏：toolbarActions 渲染在画布上方工具条，不藏进抽屉', async () => {
        stubMatchMedia(true)
        renderShell({ lockScope: true, toolbarActions: action })
        expect(await screen.findByTestId('studio-mobile-tabbar')).toBeTruthy()
        const slot = screen.getByTestId('studio-toolbar-actions')
        expect(within(slot).getByTestId('tb-action')).toBeTruthy()
        // 未打开抽屉时工具动作已可达（无 dialog 在场）。
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('hideAi=true 不影响 toolbarActions 渲染', async () => {
        renderShell({ lockScope: true, hideAi: true, toolbarActions: action })
        expect(await screen.findByTestId('studio-desktop-panels')).toBeTruthy()
        expect(screen.getByTestId('tb-action')).toBeTruthy()
        expect(fetchVision).not.toHaveBeenCalled()
    })
})

describe('T5-B 桌面栏宽布局 localStorage 持久化（稳定契约）', () => {
    it('writeStudioShellLayout 写入 task-specific key，readStudioShellLayout 读回', () => {
        const layout = { assets: 20, canvas: 55, ai: 25 }
        writeStudioShellLayout(STUDIO_SHELL_LAYOUT_KEY, layout)
        expect(window.localStorage.getItem(STUDIO_SHELL_LAYOUT_KEY)).toBe(JSON.stringify(layout))
        expect(readStudioShellLayout(STUDIO_SHELL_LAYOUT_KEY)).toEqual(layout)
    })

    it('hideAi 布局使用独立 key（只存/读资产+画布）', () => {
        const layout = { assets: 30, canvas: 70 }
        writeStudioShellLayout(STUDIO_SHELL_LAYOUT_KEY_NO_AI, layout)
        expect(readStudioShellLayout(STUDIO_SHELL_LAYOUT_KEY_NO_AI)).toEqual(layout)
        expect(readStudioShellLayout(STUDIO_SHELL_LAYOUT_KEY)).toBeUndefined()
    })

    it('localStorage 不可用时 fail-open：读返回 undefined，写不抛错', () => {
        const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('denied')
        })
        const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('denied')
        })
        expect(() => writeStudioShellLayout(STUDIO_SHELL_LAYOUT_KEY, { assets: 1 })).not.toThrow()
        expect(readStudioShellLayout(STUDIO_SHELL_LAYOUT_KEY)).toBeUndefined()
        getSpy.mockRestore()
        setSpy.mockRestore()
    })

    it('损坏的持久化内容按无布局处理', () => {
        window.localStorage.setItem(STUDIO_SHELL_LAYOUT_KEY, 'not-json{')
        expect(readStudioShellLayout(STUDIO_SHELL_LAYOUT_KEY)).toBeUndefined()
        window.localStorage.setItem(STUDIO_SHELL_LAYOUT_KEY, '[1,2,3]')
        expect(readStudioShellLayout(STUDIO_SHELL_LAYOUT_KEY)).toBeUndefined()
    })

    it('桌面渲染时按 hideAi 读取对应 layout key', async () => {
        const getSpy = vi.spyOn(Storage.prototype, 'getItem')
        renderShell({ lockScope: true })
        expect(await screen.findByTestId('studio-desktop-panels')).toBeTruthy()
        expect(getSpy).toHaveBeenCalledWith(STUDIO_SHELL_LAYOUT_KEY)
        getSpy.mockRestore()
    })

    it('hideAi=true 桌面渲染读取 no-ai layout key，不碰三栏 key', async () => {
        const getSpy = vi.spyOn(Storage.prototype, 'getItem')
        renderShell({ lockScope: true, hideAi: true })
        expect(await screen.findByTestId('studio-desktop-panels')).toBeTruthy()
        expect(getSpy).toHaveBeenCalledWith(STUDIO_SHELL_LAYOUT_KEY_NO_AI)
        expect(getSpy).not.toHaveBeenCalledWith(STUDIO_SHELL_LAYOUT_KEY)
        getSpy.mockRestore()
    })
})
