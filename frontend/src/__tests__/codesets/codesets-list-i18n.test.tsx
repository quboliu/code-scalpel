import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { AbstractIntlMessages } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enrichProject } from '@/app/(dashboard)/codesets/_components/codeset-model'
import ProjectsPage from '@/app/(dashboard)/codesets/page'
import { CODESETS_ANALYSIS_POLL_INTERVAL_MS, shouldPollCodesetsList } from '@/lib/codesets-list-refresh'
import { I18nProvider } from '@/lib/i18n'
import { api, type Project } from '@/lib/api'
import zhMessages from '../../../messages/zh.json'

type CodesetProjectFixture = Project & {
    analysis_status?: 'failed' | 'analyzing' | 'analyzed' | 'none'
    stats?: {
        entities_total?: number
        files?: number
    }
    file_count?: number
    languages?: Record<string, number>
    frameworks?: { name: string; entity_count?: number }[]
    has_tests?: boolean
    license?: string
}

vi.mock('@/lib/api', () => ({
    api: {
        projects: {
            listAll: vi.fn(),
        },
        paradigms: {
            list: vi.fn(),
        },
    },
}))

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
        useSearchParams: () => new URLSearchParams(),
    }
})

beforeEach(() => {
    vi.mocked(api.paradigms.list).mockResolvedValue({ paradigms: [], total: 0 })
})

afterEach(() => {
    vi.clearAllMocks()
})

function renderPage() {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
        },
    })

    return render(
        <NextIntlClientProvider locale="zh" messages={zhMessages as unknown as AbstractIntlMessages}>
            <I18nProvider>
                <QueryClientProvider client={queryClient}>
                    <ProjectsPage />
                </QueryClientProvider>
            </I18nProvider>
        </NextIntlClientProvider>,
    )
}

describe('codesets list i18n', () => {
    it('preserves supplied metadata and leaves missing project facts absent', () => {
        const project: Project = {
            id: '83afa9c7-5cc6-49f5-9256-6a7475587431',
            name: 'Gin', description: '', owner_id: 'owner', language: 'go', visibility: 'private',
            source_type: 'zip_upload', created_at: '2026-07-03', updated_at: '2026-07-03',
        }
        const view = enrichProject(project)
        for (const field of ['kind', 'license', 'stats', 'has_tests', 'analysis_status', 'architecture', 'analyzed_at']) {
            expect(view).not.toHaveProperty(field)
        }
        const reported = { ...project, license: 'MIT', has_tests: false, stats: { entities_total: 0 } }
        expect(enrichProject(reported)).toMatchObject(reported)
    })

    it('polls project metadata while any analysis is still running', () => {
        expect(shouldPollCodesetsList({
            projects: [
                { analysis_status: 'failed' },
                { analysis_status: 'analyzing' },
            ],
        })).toBe(true)
        expect(shouldPollCodesetsList({
            projects: [
                { analysis_status: 'failed' },
                { analysis_status: 'analyzed' },
                { analysis_status: 'none' },
            ],
        })).toBe(false)
        expect(CODESETS_ANALYSIS_POLL_INTERVAL_MS).toBe(5000)
    })

    it('localizes the filter surface and card metadata in Chinese', async () => {
        const project: CodesetProjectFixture = {
            id: 'polyglot-1',
            owner_id: 'u1',
            name: 'polyglot-repo',
            description: 'Fixture project',
            visibility: 'private',
            source_type: 'zip_upload',
            language: 'polyglot',
            created_at: '2026-07-03T00:00:00Z',
            updated_at: '2026-07-03T00:00:00Z',
            analysis_status: 'analyzed',
            stats: { entities_total: 1200, files: 3 },
            file_count: 3,
            languages: {},
            frameworks: [],
            has_tests: true,
            license: 'MIT',
        }

        vi.mocked(api.projects.listAll).mockResolvedValue({
            total: 1,
            page: 1,
            page_size: 100,
            projects: [project],
        })

        const { container } = renderPage()

        expect(await screen.findByRole('heading', { name: '代码集' })).toBeTruthy()
        expect(screen.getByPlaceholderText('按名称筛选…')).toBeTruthy()
        expect(screen.getByText('排序')).toBeTruthy()
        expect(screen.getByRole('option', { name: '最近更新' })).toBeTruthy()
        expect(screen.getByText('已分析')).toBeTruthy()
        expect(screen.getByText('实体')).toBeTruthy()
        expect(screen.getByText(/3 文件/)).toBeTruthy()
        expect(screen.getByText('含测试')).toBeTruthy()
        expect(container.querySelector('img[src="/lang-icons/polyglot.svg"]')).not.toBeNull()

        expect(screen.queryByText('Filters')).toBeNull()
        expect(screen.queryByText('Recently updated')).toBeNull()
        expect(screen.queryByText('Analyzed')).toBeNull()
    })
})
