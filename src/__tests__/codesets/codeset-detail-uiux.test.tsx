import { createElement, type ReactElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import enMessages from '../../../messages/en.json'
import zhMessages from '../../../messages/zh.json'
import zhTWMessages from '../../../messages/zh-TW.json'
import jaMessages from '../../../messages/ja.json'
import koMessages from '../../../messages/ko.json'
import ruMessages from '../../../messages/ru.json'

import CodesetDetailLayout from '@/app/(dashboard)/codesets/[id]/layout'
import ProjectDetailPage from '@/app/(dashboard)/codesets/[id]/page'
import { ProfileEmptyState } from '@/app/(dashboard)/codesets/[id]/_components/ProfileEmptyState'
import { SourceUploadCard } from '@/app/(dashboard)/codesets/[id]/_components/SourceUploadCard'
import { AnimatedSegmentedSwitch, type AnimatedSegmentedSwitchItem } from '@/components/codeset-workspace/AnimatedSegmentedSwitch'
import { ApiError, type Project } from '@/lib/api'

const apiMocks = vi.hoisted(() => ({
    getProject: vi.fn(),
    profileCard: vi.fn(),
    rerunTrack: vi.fn(),
    uploadSourceArchive: vi.fn(),
    createJob: vi.fn(),
}))

const i18nState = vi.hoisted(() => ({ locale: 'en' }))
const paradigmSoulStripMock = vi.hoisted(() => vi.fn(() => null))

vi.mock('@/lib/api', async () => {
    const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    return {
        ...actual,
        api: {
            ...actual.api,
            projects: {
                ...actual.api.projects,
                get: apiMocks.getProject,
                uploadSourceArchive: apiMocks.uploadSourceArchive,
            },
            space: { ...actual.api.space, profileCard: apiMocks.profileCard },
            artifacts: { ...actual.api.artifacts, rerunTrack: apiMocks.rerunTrack },
            jobs: { ...actual.api.jobs, create: apiMocks.createJob },
        },
    }
})

vi.mock('next/navigation', () => ({
    useParams: () => ({ id: 'codeset-1' }),
    usePathname: () => '/codesets/codeset-1',
    useSearchParams: () => new URLSearchParams(),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: i18nState.locale,
        t: (key: string) => lookupMessage(i18nState.locale, key),
    }),
}))

vi.mock('@/components/layout/immersive-mode', () => ({ useImmersive: () => ({ immersive: false }) }))
vi.mock('@/stores/useCodyPageContextStore', () => ({
    useCodyPageContextStore: (selector: (state: { syncPath: () => void }) => unknown) =>
        selector({ syncPath: () => undefined }),
}))
vi.mock('@/components/codeset-workspace/CodesetChatSidebar', () => ({ CodesetChatSidebar: () => null }))
vi.mock('@/components/codeset-workspace/FilesTopbarControls', () => ({ FilesTopbarControls: () => null }))
vi.mock('@/components/paradigms/ParadigmSoulStrip', () => ({ ParadigmSoulStrip: paradigmSoulStripMock }))
vi.mock('@/components/hf/Tag', () => ({
    Tag: ({ label }: { label?: string }) => createElement('span', { 'data-testid': 'hf-tag' }, label),
}))

function lookupMessage(locale: string, key: string): string {
    const table: Record<string, unknown> = { en: enMessages, zh: zhMessages }
    const root = table[locale] ?? enMessages
    const value = key
        .split('.')
        .reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), root)
    return typeof value === 'string' ? value : key
}

let queryClient: QueryClient | undefined

function renderWithClient(ui: ReactElement) {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

function makeProject(overrides: Record<string, unknown> = {}): Project {
    return {
        id: 'codeset-1',
        name: 'Demo Codeset',
        language: 'go',
        visibility: 'private',
        source_type: 'git',
        analysis_status: 'success',
        ...overrides,
    } as unknown as Project
}

beforeEach(() => {
    apiMocks.getProject.mockReset()
    apiMocks.profileCard.mockReset()
    apiMocks.rerunTrack.mockReset()
    apiMocks.uploadSourceArchive.mockReset()
    apiMocks.createJob.mockReset()
    paradigmSoulStripMock.mockClear()
    i18nState.locale = 'en'
})

afterEach(() => {
    cleanup()
    queryClient?.clear()
    queryClient = undefined
})

const StubIcon = () => null

const MAIN_TABS: AnimatedSegmentedSwitchItem[] = [
    { key: 'profile', href: '/codesets/codeset-1', label: 'Profile', icon: StubIcon },
    { key: 'code', href: '/codesets/codeset-1/files', label: 'Code', icon: StubIcon },
    { key: 'visual', href: '/codesets/codeset-1/graph', label: 'Visual', icon: StubIcon },
    { key: 'space', href: '/codesets/codeset-1/space', label: 'Space', icon: StubIcon },
    { key: 'chat', label: 'Chat', icon: StubIcon },
]

describe('#1 主切换：roving tabindex 与响应式标签', () => {
    function renderSwitch(onChange = vi.fn()) {
        render(
            <AnimatedSegmentedSwitch
                items={MAIN_TABS}
                activeKey="profile"
                ariaLabel="Codeset primary view switch"
                onChange={onChange}
                responsiveLabels
                variant="topbar"
            />,
        )
        return onChange
    }

    it('五段混合 Link/button，仅当前 tab 在 Tab 序列中', () => {
        renderSwitch()

        const tabs = screen.getAllByRole('tab')
        expect(tabs).toHaveLength(5)
        expect(tabs[0].tagName).toBe('A')
        expect(tabs[4].tagName).toBe('BUTTON')
        expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1, -1, -1])
    })

    it('ArrowRight/ArrowLeft 循环移动 DOM focus，Home/End 跳首尾，不触发 onChange', () => {
        const onChange = renderSwitch()
        const tabs = screen.getAllByRole('tab')

        tabs[0].focus()
        fireEvent.keyDown(tabs[0], { key: 'ArrowRight' })
        expect(document.activeElement).toBe(tabs[1])
        expect(tabs.map((tab) => tab.tabIndex)).toEqual([-1, 0, -1, -1, -1])

        fireEvent.keyDown(tabs[1], { key: 'ArrowLeft' })
        expect(document.activeElement).toBe(tabs[0])

        // 首部再向左 → 循环到尾部（Chat button）
        fireEvent.keyDown(tabs[0], { key: 'ArrowLeft' })
        expect(document.activeElement).toBe(tabs[4])
        expect(tabs.map((tab) => tab.tabIndex)).toEqual([-1, -1, -1, -1, 0])

        // 尾部再向右 → 循环回首部
        fireEvent.keyDown(tabs[4], { key: 'ArrowRight' })
        expect(document.activeElement).toBe(tabs[0])

        fireEvent.keyDown(tabs[0], { key: 'End' })
        expect(document.activeElement).toBe(tabs[4])
        fireEvent.keyDown(tabs[4], { key: 'Home' })
        expect(document.activeElement).toBe(tabs[0])

        // 全程只移动焦点，不改变 Chat 状态/路由语义
        expect(onChange).not.toHaveBeenCalled()
    })

    it('其它按键不被吞掉', () => {
        const onChange = renderSwitch()
        const tabs = screen.getAllByRole('tab')

        tabs[0].focus()
        fireEvent.keyDown(tabs[0], { key: 'x' })
        expect(document.activeElement).toBe(tabs[0])
        fireEvent.keyDown(tabs[0], { key: 'Enter' })
        expect(onChange).not.toHaveBeenCalled()
    })

    it('Chat toggle 点击仍走 onChange（业务语义不变）', () => {
        const onChange = renderSwitch()

        fireEvent.click(screen.getAllByRole('tab')[4])
        expect(onChange).toHaveBeenCalledWith('chat')
    })

    it('响应式标签：<lg 名称以 sr-only 保留在可访问名称中，≥lg 经 CSS 类显示，无内联宽度', () => {
        renderSwitch()

        for (const tab of screen.getAllByRole('tab')) {
            const label = tab.querySelector('span')
            expect(label).not.toBeNull()
            expect(label!.classList.contains('sr-only')).toBe(true)
            expect(label!.classList.contains('lg:not-sr-only')).toBe(true)
            expect((label!.textContent ?? '').length).toBeGreaterThan(0)
            expect(tab.getAttribute('aria-label')).toBe(label!.textContent)
            expect(tab.className).toContain('lg:w-auto')
            expect((tab as HTMLElement).style.width).toBe('')
        }
    })
})

describe('#1/#7 layout 顶栏：主切换结构与进行中徽章', () => {
    function renderLayout() {
        return renderWithClient(
            <CodesetDetailLayout>
                <div>page body</div>
            </CodesetDetailLayout>,
        )
    }

    it('顶栏渲染五段主切换，标签结构响应式且 roving tabindex 生效', async () => {
        apiMocks.getProject.mockResolvedValue(makeProject())
        apiMocks.profileCard.mockResolvedValue({ found: false, status: { status: 'ready' } })
        renderLayout()

        const tablist = await screen.findByRole('tablist', { name: 'Codeset primary view switch' })
        const tabs = within(tablist).getAllByRole('tab')
        expect(tabs).toHaveLength(5)
        expect(tabs.map((tab) => tab.getAttribute('aria-label'))).toEqual(['Profile', 'Code', 'Visual', 'Space', 'Chat'])
        expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1, -1, -1])
        for (const tab of tabs) {
            const label = tab.querySelector('span')
            expect(label!.classList.contains('sr-only')).toBe(true)
            expect(label!.classList.contains('lg:not-sr-only')).toBe(true)
        }
    })

    it('分析中显示分析进度徽章', async () => {
        apiMocks.getProject.mockResolvedValue(makeProject({ analysis_status: 'analyzing' }))
        apiMocks.profileCard.mockResolvedValue({ found: false, status: { status: 'ready' } })
        renderLayout()

        const badge = await screen.findByRole('status')
        expect(badge.textContent).toContain(enMessages.projectOverview.progressAnalyzing)
    })

    it('Profile queued 显示排队徽章', async () => {
        apiMocks.getProject.mockResolvedValue(makeProject())
        apiMocks.profileCard.mockResolvedValue({ found: false, status: { status: 'queued' } })
        renderLayout()

        const badge = await screen.findByRole('status')
        expect(badge.textContent).toContain(enMessages.projectOverview.progressProfileQueued)
    })

    it('Profile generating 显示生成徽章，终态后自动消失', async () => {
        apiMocks.getProject.mockResolvedValue(makeProject())
        apiMocks.profileCard.mockResolvedValue({ found: false, status: { status: 'generating' } })
        renderLayout()

        const badge = await screen.findByRole('status')
        expect(badge.textContent).toContain(enMessages.projectOverview.progressProfileGenerating)

        act(() => {
            queryClient?.setQueryData(['space-profile-card', 'codeset-1', 'en'], {
                found: true,
                status: { status: 'ready' },
            })
        })
        await waitFor(() => {
            expect(screen.queryByRole('status')).toBeNull()
        })
    })

    it('终态（无分析、无生成）不渲染徽章', async () => {
        apiMocks.getProject.mockResolvedValue(makeProject())
        apiMocks.profileCard.mockResolvedValue({ found: false, status: { status: 'ready' } })
        renderLayout()

        await screen.findByText('Demo Codeset')
        expect(screen.queryByRole('status')).toBeNull()
    })

    it('Codeset Profile 不渲染范式信息条，范式入口只保留在 Space', async () => {
        apiMocks.getProject.mockResolvedValue(makeProject())
        apiMocks.profileCard.mockResolvedValue({ found: false, status: { status: 'ready' } })
        renderLayout()

        await screen.findByText('Demo Codeset')
        expect(paradigmSoulStripMock).not.toHaveBeenCalled()
        expect(screen.getByRole('tab', { name: 'Space' })).toBeTruthy()
    })
})

describe('#3 ProfileEmptyState', () => {
    function renderEmptyState(overrides: Partial<Parameters<typeof ProfileEmptyState>[0]> = {}) {
        return render(
            <ProfileEmptyState
                status="failed"
                error="generation exploded"
                queued={false}
                running={false}
                onGenerate={() => undefined}
                generatePending={false}
                spaceHref="/codesets/codeset-1/space"
                locale={i18nState.locale}
                {...overrides}
            />,
        )
    }

    it('去掉页面白底上的外框（容器无 border），保留居中布局与生成按钮', () => {
        const { container } = renderEmptyState()

        const root = container.firstElementChild as HTMLElement
        expect(root.className).not.toContain('border')
        expect(screen.getByRole('button', { name: /Generate Profile/ })).toBeTruthy()
    })

    it('Space 操作旁给出本地化用途说明', () => {
        renderEmptyState()

        expect(screen.getByText(enMessages.projectOverview.spaceIntro)).toBeTruthy()
        expect(screen.getByRole('link', { name: 'Space' }).getAttribute('href')).toBe('/codesets/codeset-1/space')
    })

    it('失败状态使用语义 danger 样式，不再伪装 neutral', () => {
        renderEmptyState()

        const badge = screen.getByText('Failed')
        expect(badge.className).toContain('border-red-200')
        expect(badge.className).toContain('bg-red-50')
        expect(badge.className).toContain('text-red-700')
        expect(screen.getByRole('alert').textContent).toBe('generation exploded')
    })

    it('zh locale 显示真实中文说明', () => {
        i18nState.locale = 'zh'
        renderEmptyState()

        expect(screen.getByText(zhMessages.projectOverview.spaceIntro)).toBeTruthy()
        expect(screen.getByText('生成失败')).toBeTruthy()
    })
})

describe('#4 SourceUploadCard', () => {
    function renderCard() {
        return renderWithClient(
            <SourceUploadCard project={makeProject({ source_type: 'zip_upload', analysis_status: 'none' })} zh={false} />,
        )
    }

    function dropFile(card: HTMLElement, file: File) {
        fireEvent.drop(card, { dataTransfer: { files: [file] } })
    }

    it('拖入高亮使用产品蓝 accent，不是近黑', () => {
        renderCard()

        const card = screen.getByTestId('source-upload-card')
        expect(card.className).toContain('border-gray-200')
        fireEvent.dragOver(card)
        expect(card.className).toContain('border-[var(--cs-accent)]')
        expect(card.className).toContain('bg-blue-50/60')
        expect(card.className).not.toContain('border-gray-950')
        fireEvent.dragLeave(card)
        expect(card.className).toContain('border-gray-200')
    })

    it('本地校验失败：不发起任何请求，错误有 role=alert', async () => {
        renderCard()

        dropFile(screen.getByTestId('source-upload-card'), new File(['x'], 'notes.txt', { type: 'text/plain' }))

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('Only .zip archives are supported')
        expect(apiMocks.uploadSourceArchive).not.toHaveBeenCalled()
        expect(apiMocks.createJob).not.toHaveBeenCalled()
    })

    it('源码包上传失败：阶段主文案 + 服务端细节作补充，且不创建分析 job', async () => {
        apiMocks.uploadSourceArchive.mockRejectedValue(new ApiError(500, 'upload exploded'))
        renderCard()

        dropFile(screen.getByTestId('source-upload-card'), new File(['zip'], 'src.zip', { type: 'application/zip' }))

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain(enMessages.projectOverview.uploadStageUploadFailed)
        expect(alert.textContent).toContain('upload exploded')
        expect(apiMocks.createJob).not.toHaveBeenCalled()
    })

    it('上传成功后启动分析失败：独立阶段文案，与上传失败区分', async () => {
        apiMocks.uploadSourceArchive.mockResolvedValue({ success: true, object_key: 'k' })
        apiMocks.createJob.mockRejectedValue(new ApiError(502, 'analyze exploded'))
        renderCard()

        dropFile(screen.getByTestId('source-upload-card'), new File(['zip'], 'src.zip', { type: 'application/zip' }))

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain(enMessages.projectOverview.uploadStageAnalyzeFailed)
        expect(alert.textContent).toContain('analyze exploded')
        expect(alert.textContent).not.toContain(enMessages.projectOverview.uploadStageUploadFailed)
        expect(apiMocks.uploadSourceArchive).toHaveBeenCalledTimes(1)
        expect(apiMocks.createJob).toHaveBeenCalledTimes(1)
    })
})

describe('#8 page.tsx 404 与网络错误', () => {
    function renderPage() {
        apiMocks.profileCard.mockResolvedValue({ found: false, status: { status: 'ready' } })
        return renderWithClient(<ProjectDetailPage />)
    }

    it('ApiError 404：渲染项目不存在 + 返回列表 CTA，无重试', async () => {
        apiMocks.getProject.mockRejectedValue(new ApiError(404, 'no such project'))
        renderPage()

        expect(await screen.findByText(enMessages.projectOverview.notFound)).toBeTruthy()
        expect(screen.getByText(enMessages.projectOverview.notFoundDesc)).toBeTruthy()
        const back = screen.getByRole('link', { name: enMessages.projectOverview.backToList })
        expect(back.getAttribute('href')).toBe('/codesets')
        expect(screen.queryByRole('button', { name: enMessages.projectOverview.retry })).toBeNull()
    })

    it('网络/其它失败：渲染加载失败 + 重试 CTA，绝不伪装成不存在', async () => {
        apiMocks.getProject.mockRejectedValue(new ApiError(500, 'server down'))
        renderPage()

        expect(await screen.findByText(enMessages.projectOverview.loadFailedTitle)).toBeTruthy()
        expect(screen.queryByText(enMessages.projectOverview.notFound)).toBeNull()
        expect(screen.getByRole('alert').textContent).toContain('server down')

        fireEvent.click(screen.getByRole('button', { name: enMessages.projectOverview.retry }))
        await waitFor(() => {
            expect(apiMocks.getProject.mock.calls.length).toBeGreaterThanOrEqual(2)
        })
    })
})

describe('projectOverview i18n 六语同构', () => {
    const NEW_KEYS = [
        'backToList',
        'notFoundDesc',
        'loadFailedTitle',
        'loadFailedDesc',
        'retry',
        'spaceIntro',
        'uploadStageUploadFailed',
        'uploadStageAnalyzeFailed',
        'progressAnalyzing',
        'progressProfileQueued',
        'progressProfileGenerating',
    ] as const

    it('六语 projectOverview key 集合一致、新增 key 非空且非英文占位', () => {
        const locales: Array<[string, Record<string, unknown>]> = [
            ['en', enMessages.projectOverview],
            ['zh', zhMessages.projectOverview],
            ['zh-TW', zhTWMessages.projectOverview],
            ['ja', jaMessages.projectOverview],
            ['ko', koMessages.projectOverview],
            ['ru', ruMessages.projectOverview],
        ]
        const enBlock = enMessages.projectOverview as Record<string, string>
        const referenceKeys = Object.keys(enBlock).sort()

        for (const [locale, block] of locales) {
            expect(Object.keys(block).sort(), `${locale} projectOverview key 集合不一致`).toEqual(referenceKeys)
            for (const key of NEW_KEYS) {
                const value = block[key]
                expect(typeof value, `${locale}.projectOverview.${key} 缺失`).toBe('string')
                expect((value as string).length, `${locale}.projectOverview.${key} 为空`).toBeGreaterThan(0)
                if (locale !== 'en') {
                    expect(value, `${locale}.projectOverview.${key} 疑似英文占位`).not.toBe(enBlock[key])
                }
            }
        }
    })
})
