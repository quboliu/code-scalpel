import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { AbstractIntlMessages } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ProfileCardReader } from '@/app/(dashboard)/codesets/[id]/_components/ProfileCardReader'
import { api, type FileTreeResponse } from '@/lib/api'
import { I18nProvider } from '@/lib/i18n'

import enMessages from '../../../messages/en.json'
import jaMessages from '../../../messages/ja.json'
import koMessages from '../../../messages/ko.json'
import ruMessages from '../../../messages/ru.json'
import zhMessages from '../../../messages/zh.json'
import zhTWMessages from '../../../messages/zh-TW.json'

vi.mock('@/lib/api', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/lib/api')>()
    return {
        ...actual,
        api: {
            ...actual.api,
            files: {
                ...actual.api.files,
                tree: vi.fn(),
            },
        },
    }
})

vi.mock('next/navigation', async () => {
    const actual = await vi.importActual<typeof import('next/navigation')>('next/navigation')
    return {
        ...actual,
        useRouter: () => ({
            push: vi.fn(),
            replace: vi.fn(),
            prefetch: vi.fn(),
            refresh: vi.fn(),
        }),
    }
})

// jsdom 不实现元素滚动；scrollToHeading 路径只关心它可被调用。
if (typeof HTMLElement.prototype.scrollTo !== 'function') {
    HTMLElement.prototype.scrollTo = () => {}
}

const MARKDOWN = ['# Overview', '', 'Intro paragraph.', '', '## Details', '', 'More text.'].join('\n')

const TREE_WITH_ONE_FILE = {
    total_files: 1,
    total_dirs: 0,
    root: {
        type: 'dir',
        name: '',
        path: '',
        children: [
            { type: 'file', name: 'index.ts', path: 'src/index.ts', children: [] },
        ],
    },
} as FileTreeResponse

function asMessages(messages: unknown): AbstractIntlMessages {
    return messages as unknown as AbstractIntlMessages
}

function profileReaderBlock(messages: unknown): Record<string, string> {
    return (messages as unknown as Record<string, Record<string, string>>).profileReader
}

function renderReader(messages: AbstractIntlMessages = asMessages(enMessages), locale = 'en') {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
        },
    })

    return render(
        <NextIntlClientProvider locale={locale} messages={messages}>
            <I18nProvider>
                <QueryClientProvider client={queryClient}>
                    <ProfileCardReader markdown={MARKDOWN} fileLinkBase="/files" projectId="proj-1" profilePath="profile.md" />
                </QueryClientProvider>
            </I18nProvider>
        </NextIntlClientProvider>,
    )
}

beforeEach(() => {
    vi.mocked(api.files.tree).mockResolvedValue(TREE_WITH_ONE_FILE)
    window.history.replaceState(null, '', '/')
})

afterEach(() => {
    vi.clearAllMocks()
})

describe('ProfileCardReader 桌面 PaneRailChrome 迁移', () => {
    it('outline rail：toggle 带 aria-expanded/aria-controls，折叠后面板 hidden，再展开恢复', () => {
        renderReader()

        const toggle = screen.getByRole('button', { name: 'Collapse outline' })
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        expect(toggle.getAttribute('aria-controls')).toBe('profile-outline-panel')

        const panel = document.getElementById('profile-outline-panel')
        expect(panel).not.toBeNull()
        expect(panel!.hasAttribute('hidden')).toBe(false)

        fireEvent.click(toggle)

        const expandToggle = screen.getByRole('button', { name: 'Expand outline' })
        expect(expandToggle.getAttribute('aria-expanded')).toBe('false')
        expect(expandToggle.getAttribute('aria-controls')).toBe('profile-outline-panel')
        expect(panel!.hasAttribute('hidden')).toBe(true)

        fireEvent.click(expandToggle)
        expect(screen.getByRole('button', { name: 'Collapse outline' }).getAttribute('aria-expanded')).toBe('true')
        expect(panel!.hasAttribute('hidden')).toBe(false)
    })

    it('source rail：toggle 带 aria-expanded/aria-controls，折叠后面板 hidden', () => {
        renderReader()

        const toggle = screen.getByRole('button', { name: 'Collapse source files' })
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        expect(toggle.getAttribute('aria-controls')).toBe('profile-source-panel')

        const panel = document.getElementById('profile-source-panel')
        expect(panel).not.toBeNull()
        expect(panel!.hasAttribute('hidden')).toBe(false)

        fireEvent.click(toggle)

        expect(screen.getByRole('button', { name: 'Expand source files' }).getAttribute('aria-expanded')).toBe('false')
        expect(panel!.hasAttribute('hidden')).toBe(true)
    })

    it('source rail：显示文件计数徽标（treeData.total_files，与旧 ProfileSourceRail meta 一致）', async () => {
        renderReader()

        const panel = document.getElementById('profile-source-panel')
        expect(panel).not.toBeNull()
        expect(await within(panel as HTMLElement).findByText('1F')).toBeTruthy()
    })

    it('rail 文案来自 messages（zh locale）', () => {
        renderReader(asMessages(zhMessages), 'zh')

        expect(screen.getByRole('button', { name: '收起大纲' })).toBeTruthy()
        expect(screen.getByRole('button', { name: '收起源码文件' })).toBeTruthy()
        // 移动端 disclosure 标题同样取自 messages
        expect(screen.getByRole('region', { name: '大纲' })).toBeTruthy()
        expect(screen.getByRole('region', { name: '源码文件' })).toBeTruthy()
    })
})

describe('ProfileCardReader 移动端 inline disclosure', () => {
    it('outline disclosure 出现，关闭按钮关闭后可经 state 重新打开', () => {
        renderReader()

        const region = screen.getByRole('region', { name: 'Outline' })
        expect(region.querySelector('#profile-mobile-outline-panel')).not.toBeNull()
        expect(within(region).getByText('Jump to a section of this profile.')).toBeTruthy()

        const closeButton = within(region).getByRole('button', { name: 'Close outline' })
        expect(closeButton.getAttribute('aria-expanded')).toBe('true')
        expect(closeButton.getAttribute('aria-controls')).toBe('profile-mobile-outline-panel')

        fireEvent.click(closeButton)
        expect(screen.queryByRole('region', { name: 'Outline' })).toBeNull()

        // style menu / rail toggle 共用一个 state：重新展开后 disclosure 恢复
        fireEvent.click(screen.getByRole('button', { name: 'Expand outline' }))
        expect(screen.getByRole('region', { name: 'Outline' })).toBeTruthy()
    })

    it('outline disclosure 的 heading jump 走同一条 scrollToHeading 路径（hash 更新）', () => {
        renderReader()

        const region = screen.getByRole('region', { name: 'Outline' })
        const link = within(region).getByRole('link', { name: 'Details' })
        const expectedHash = link.getAttribute('href')
        expect(expectedHash).toBe('#profile-card-heading-details')

        fireEvent.click(link)
        expect(window.location.hash).toBe(expectedHash)
    })

    it('source disclosure 出现并渲染树节点与文件计数徽标，关闭按钮可关闭', async () => {
        renderReader()

        const region = screen.getByRole('region', { name: 'Source files' })
        expect(within(region).getByText('Browse the source files referenced by this profile.')).toBeTruthy()
        expect(await within(region).findByRole('button', { name: 'index.ts' })).toBeTruthy()
        expect(within(region).getByText('1F')).toBeTruthy()

        fireEvent.click(within(region).getByRole('button', { name: 'Close source files' }))
        expect(screen.queryByRole('region', { name: 'Source files' })).toBeNull()
    })

    it('source disclosure loading 态与桌面语义一致（role=status），计数徽标尚未出现', () => {
        vi.mocked(api.files.tree).mockReturnValue(new Promise(() => {}))
        renderReader()

        const region = screen.getByRole('region', { name: 'Source files' })
        expect(within(region).getByRole('status', { name: 'Loading source tree…' })).toBeTruthy()
        expect(within(region).queryByText('1F')).toBeNull()
    })

    it('source disclosure error 态展示失败文案', async () => {
        vi.mocked(api.files.tree).mockRejectedValue(new Error('boom'))
        renderReader()

        const region = screen.getByRole('region', { name: 'Source files' })
        expect(await within(region).findByText('Failed to load source tree.')).toBeTruthy()
    })

    it('source disclosure empty 态展示空态文案', async () => {
        vi.mocked(api.files.tree).mockResolvedValue({ total_files: 0, total_dirs: 0 } as unknown as FileTreeResponse)
        renderReader()

        const region = screen.getByRole('region', { name: 'Source files' })
        await waitFor(() => {
            expect(within(region).getByText('No source tree.')).toBeTruthy()
        })
    })
})

describe('profileReader i18n 文案', () => {
    it('六语 profileReader key 齐全且结构一致', () => {
        const locales: Array<[string, unknown]> = [
            ['en', enMessages],
            ['zh', zhMessages],
            ['zh-TW', zhTWMessages],
            ['ja', jaMessages],
            ['ko', koMessages],
            ['ru', ruMessages],
        ]
        const referenceKeys = Object.keys(profileReaderBlock(enMessages)).sort()
        expect(referenceKeys.length).toBeGreaterThan(0)

        for (const [locale, messages] of locales) {
            const block = profileReaderBlock(messages)
            expect(block, `${locale} 缺少 profileReader 命名空间`).toBeTruthy()
            expect(Object.keys(block).sort(), `${locale} profileReader key 不一致`).toEqual(referenceKeys)
            for (const [key, value] of Object.entries(block)) {
                expect(typeof value, `${locale}.profileReader.${key} 应为字符串`).toBe('string')
                expect(value.length, `${locale}.profileReader.${key} 不应为空`).toBeGreaterThan(0)
            }
        }
    })
})
