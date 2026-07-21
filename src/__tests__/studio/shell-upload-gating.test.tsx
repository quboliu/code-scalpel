import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { ParadigmPeekProvider } from '@/components/paradigms/ParadigmPeekDrawer'
import { I18nProvider } from '@/lib/i18n'
import zhMessages from '../../../messages/zh.json'

/**
 * T5-B 上传门控钉子：
 *  - personal scope：上传按钮禁用并显示说明（不再只是「不传 onUpload 就藏起来」）。
 *  - codeset scope + allowUpload=true：上传可用，走 SpaceStudioStore.uploadFile 路径。
 *  - readOnly=true + allowUpload=true：上传入口保持可用（Space 页例外能力）。
 */

const { uploadFileSpy, fetchVision } = vi.hoisted(() => ({
    uploadFileSpy: vi.fn(),
    fetchVision: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@/lib/studio/spaceStore', () => ({
    SpaceStudioStore: class SpaceStudioStore {
        readonly projectId = 'proj-1'
        uploadFile = uploadFileSpy
        tree = vi.fn().mockResolvedValue([])
        getContent = vi.fn().mockResolvedValue('')
        saveContent = vi.fn().mockResolvedValue(undefined)
    },
}))

vi.mock('@/lib/studio/getStore', async () => {
    const { SpaceStudioStore } = await import('@/lib/studio/spaceStore')
    const personalStore = {
        tree: vi.fn().mockResolvedValue([]),
        getContent: vi.fn().mockResolvedValue(''),
        saveContent: vi.fn().mockResolvedValue(undefined),
        createDraft: vi.fn(),
        createFolder: vi.fn(),
        rename: vi.fn(),
        remove: vi.fn(),
        move: vi.fn(),
    }
    return {
        getStudioStore: (scope?: { kind: string }) =>
            scope?.kind === 'codeset' ? new SpaceStudioStore('proj-1') : personalStore,
    }
})

vi.mock('@/lib/studio/capabilities', () => ({
    fetchStudioVisionCapability: (...args: unknown[]) => fetchVision(...args),
    NO_VISION_NOTICE: 'no-vision',
}))

vi.mock('sonner', () => ({
    toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
}))

import StudioShell from '@/components/studio/StudioShell'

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

// jsdom 无 ResizeObserver（react-resizable-panels 需要）：补空实现以走真实 Group 渲染路径。
if (typeof window.ResizeObserver !== 'function') {
    window.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver
}

function renderShell(props: Record<string, unknown>) {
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

beforeEach(() => {
    uploadFileSpy.mockReset().mockResolvedValue(undefined)
    fetchVision.mockReset().mockResolvedValue({ available: false })
    stubDesktopMatchMedia()
})

describe('T5-B 上传门控', () => {
    it('personal scope：上传按钮禁用并显示说明', async () => {
        renderShell({ lockScope: true })
        expect(await screen.findByTestId('studio-shell')).toBeTruthy()

        const button = screen.getByTestId('studio-upload-button')
        expect(button.hasAttribute('disabled')).toBe(true)
        expect(button.getAttribute('data-upload-disabled')).toBe('true')
        expect(screen.getByTestId('studio-upload-disabled-reason').textContent).toBe('个人空间暂不支持上传文件。')
    })

    it('codeset scope + allowUpload=true：上传可用并触发 SpaceStudioStore.uploadFile', async () => {
        const { container } = renderShell({
            lockScope: true,
            initialScope: { kind: 'codeset', projectId: 'proj-1' },
            allowUpload: true,
        })
        expect(await screen.findByTestId('studio-shell')).toBeTruthy()

        const button = screen.getByTestId('studio-upload-button')
        expect(button.hasAttribute('disabled')).toBe(false)
        expect(screen.queryByTestId('studio-upload-disabled-reason')).toBeNull()

        const input = container.querySelector('input[type="file"]')
        expect(input).not.toBeNull()
        const file = new File(['hello'], 'hello.md', { type: 'text/markdown' })
        fireEvent.change(input!, { target: { files: [file] } })

        await waitFor(() => expect(uploadFileSpy).toHaveBeenCalledTimes(1))
        expect(uploadFileSpy).toHaveBeenCalledWith(file, null)
    })

    it('readOnly=true + allowUpload=true 的 Space 场景：上传入口保持可用', async () => {
        renderShell({
            lockScope: true,
            readOnly: true,
            allowUpload: true,
            initialScope: { kind: 'codeset', projectId: 'proj-1' },
        })
        expect(await screen.findByTestId('studio-shell')).toBeTruthy()

        const button = screen.getByTestId('studio-upload-button')
        expect(button.hasAttribute('disabled')).toBe(false)
        expect(screen.queryByTestId('studio-upload-disabled-reason')).toBeNull()
    })

    it('hideAi=true 时不请求 fetchStudioVisionCapability', async () => {
        renderShell({
            lockScope: true,
            hideAi: true,
            initialScope: { kind: 'codeset', projectId: 'proj-1' },
        })
        expect(await screen.findByTestId('studio-shell')).toBeTruthy()
        await new Promise((r) => setTimeout(r, 50))
        expect(fetchVision).not.toHaveBeenCalled()
    })
})
