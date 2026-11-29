import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { ParadigmPeekProvider } from '@/components/paradigms/ParadigmPeekDrawer'
import { I18nProvider } from '@/lib/i18n'
import zhMessages from '../../../messages/zh.json'

/**
 * T5-C 钉子（StudioShell 层）：
 *  - #7 `?` 帮助浮层：快捷键打开、帮助按钮（aria-keyshortcuts + data-testid）打开、
 *    input 内打 `?` 不拦截、ESC 关闭。
 *  - #8 aiBusy 可见性：busy 时画布角标出现；busy 切文件给 toast.info 轻提示但仍立即切换。
 *  - G5 视图级 ErrorBoundary：canvas 崩溃不拖垮 FileTree/AI 区，AI 区崩溃不拖垮
 *    canvas/FileTree，切文件（resetKeys 变化）后恢复。
 */

const { fetchVision, toastInfo, throwForNode, aiThrow } = vi.hoisted(() => ({
    fetchVision: vi.fn(),
    toastInfo: vi.fn(),
    throwForNode: { current: null as string | null },
    aiThrow: { current: false },
}))

let mockNodes: unknown[] = []

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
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
        error: vi.fn(),
        success: vi.fn(),
        info: (...args: unknown[]) => toastInfo(...args),
        warning: vi.fn(),
    },
}))

// AiPanel stub：保留 onBusyChange 接线（busy 测试的触发源），可按需 throw（G5 测试）。
vi.mock('@/components/studio/AiPanel', async () => {
    const React = await import('react')
    return {
        default: (props: { onBusyChange?: (busy: boolean) => void }) => {
            if (aiThrow.current) throw new Error('boom: ai panel')
            return React.createElement(
                'button',
                { 'data-testid': 'mock-ai-busy', onClick: () => props.onBusyChange?.(true) },
                'AI stub',
            )
        },
    }
})

// CanvasPane 包装：指定 node id 时 throw（G5 测试），其余委托真实实现（保留真实 tablist 等）。
vi.mock('@/components/studio/CanvasPane', async (importOriginal) => {
    const React = await import('react')
    const mod = await importOriginal<typeof import('@/components/studio/CanvasPane')>()
    const Real = mod.default
    return {
        default: (props: { node?: { id: string } | null }) => {
            if (props.node && props.node.id === throwForNode.current) throw new Error('boom: canvas')
            return React.createElement(Real, props as never)
        },
    }
})

import StudioShell from '@/components/studio/StudioShell'

const DOCS = [
    { id: 'doc-1', parentId: null, kind: 'document', name: 'one.md', updatedAt: '', sortOrder: 0 },
    { id: 'doc-2', parentId: null, kind: 'document', name: 'two.md', updatedAt: '', sortOrder: 1 },
]

function stubDesktopMatchMedia() {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
    }))
}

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
                        <StudioShell {...props} />
                    </ParadigmPeekProvider>
                </QueryClientProvider>
            </I18nProvider>
        </NextIntlClientProvider>,
    )
}

function treeRow(id: string): HTMLElement {
    const el = document.querySelector<HTMLElement>(`[role="treeitem"][data-node-id="${id}"]`)
    if (!el) throw new Error(`treeitem ${id} 不在 DOM 中`)
    return el
}

beforeEach(() => {
    fetchVision.mockReset().mockResolvedValue({ available: false })
    toastInfo.mockClear()
    throwForNode.current = null
    aiThrow.current = false
    mockNodes = []
    stubDesktopMatchMedia()
})

describe('T5-C #7 `?` 帮助浮层', () => {
    it('帮助按钮带 data-testid 与 aria-keyshortcuts，点击打开 dialog，ESC 关闭', async () => {
        renderShell({ lockScope: true })
        const button = await screen.findByTestId('studio-help-button')
        expect(button.getAttribute('aria-keyshortcuts')).toBe('?')

        fireEvent.click(button)
        const dialog = await screen.findByRole('dialog')
        expect(dialog.textContent).toContain('Studio 帮助')
        expect(dialog.textContent).toContain('⌘K / Ctrl+K')
        expect(dialog.textContent).toContain('⌘L / Ctrl+L')
        expect(dialog.textContent).toContain('AI 能力')
        expect(screen.getByRole('button', { name: '关闭' })).toBeTruthy()

        fireEvent.keyDown(dialog, { key: 'Escape' })
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    it('`?` 键打开帮助；在 input 内打 `?` 不拦截', async () => {
        mockNodes = DOCS
        renderShell({ lockScope: true })
        expect(await screen.findByTestId('studio-shell')).toBeTruthy()

        fireEvent.keyDown(document.body, { key: '?' })
        expect(await screen.findByRole('dialog')).toBeTruthy()
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

        const search = screen.getByPlaceholderText('搜索文件...')
        fireEvent.keyDown(search, { key: '?' })
        await new Promise((r) => setTimeout(r, 50))
        expect(screen.queryByRole('dialog')).toBeNull()
    })
})

describe('T5-C #8 aiBusy 可见性（不锁死切换）', () => {
    it('busy 时画布角标出现；busy 切文件 toast.info 轻提示且选中文件仍变化', async () => {
        mockNodes = DOCS
        renderShell({ lockScope: true })
        expect(await screen.findByTestId('studio-shell')).toBeTruthy()

        fireEvent.click(treeRow('doc-1'))
        await waitFor(() =>
            expect(screen.getByTestId('studio-selected-path').getAttribute('data-selected-id')).toBe('doc-1'),
        )
        expect(screen.queryByTestId('studio-ai-busy-badge')).toBeNull()

        fireEvent.click(screen.getByTestId('mock-ai-busy')) // AiPanel → onBusyChange(true)
        expect(await screen.findByTestId('studio-ai-busy-badge')).toBeTruthy()

        fireEvent.click(treeRow('doc-2'))
        await waitFor(() =>
            expect(screen.getByTestId('studio-selected-path').getAttribute('data-selected-id')).toBe('doc-2'),
        )
        expect(toastInfo).toHaveBeenCalledTimes(1)
        expect(toastInfo).toHaveBeenCalledWith('已切换文件，进行中的 AI 生成已终止。')
    })
})

describe('T5-C G5 视图级 ErrorBoundary', () => {
    it('canvas 崩溃：FileTree/AI 区仍在；切文件后 resetKeys 恢复', async () => {
        mockNodes = DOCS
        throwForNode.current = 'doc-1'
        renderShell({ lockScope: true })
        expect(await screen.findByTestId('studio-shell')).toBeTruthy()

        fireEvent.click(treeRow('doc-1'))
        const fallback = await screen.findByTestId('studio-canvas-error')
        // 布局契约：fallback 在任意壳分支（含无 ResizeObserver 降级分支，canvas 为直接
        // flex 子项）都能撑满中栏，而不是塌成一个角。
        expect(fallback.className).toContain('flex-1')
        expect(fallback.className).toContain('min-h-0')
        // 局部失败：树与 AI 区不受影响。
        expect(treeRow('doc-2')).toBeTruthy()
        expect(screen.getByTestId('mock-ai-busy')).toBeTruthy()

        throwForNode.current = null
        fireEvent.click(treeRow('doc-2'))
        await waitFor(() => expect(screen.queryByTestId('studio-canvas-error')).toBeNull())
        expect(await screen.findByRole('tablist')).toBeTruthy() // 真实 canvas 恢复（markdown 模式 tab）
    })

    it('AI 区崩溃：canvas/FileTree 仍在；切文件后恢复', async () => {
        mockNodes = DOCS
        aiThrow.current = true
        renderShell({ lockScope: true })
        expect(await screen.findByTestId('studio-ai-error')).toBeTruthy()
        // 局部失败：树与画布（空态引导）不受影响。
        expect(screen.getAllByRole('treeitem').length).toBeGreaterThan(0)
        const materials = await screen.findByTestId('studio-recent-files')
        expect(materials.querySelectorAll('button')).toHaveLength(DOCS.length)

        aiThrow.current = false
        fireEvent.click(treeRow('doc-2')) // resetKeys（leafId）变化 → 边界复位
        expect(await screen.findByTestId('mock-ai-busy')).toBeTruthy()
        expect(screen.queryByTestId('studio-ai-error')).toBeNull()
    })
})
