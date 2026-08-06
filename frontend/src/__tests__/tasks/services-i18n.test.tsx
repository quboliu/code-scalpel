import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { AbstractIntlMessages } from 'next-intl'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TasksServicesPage from '@/app/(dashboard)/tasks/services/page'
import { I18nProvider } from '@/lib/i18n'
import { api } from '@/lib/api'
import enMessages from '../../../messages/en.json'
import zhMessages from '../../../messages/zh.json'
import zhTwMessages from '../../../messages/zh-TW.json'
import jaMessages from '../../../messages/ja.json'
import koMessages from '../../../messages/ko.json'
import ruMessages from '../../../messages/ru.json'

vi.mock('@/lib/api', () => ({
    api: {
        observability: {
            get: vi.fn(),
        },
    },
}))

const overviewFixture = {
    generated_at: '2026-05-24T08:00:00Z',
    summary: {
        projects_total: 1,
        jobs_total: 2,
        pending_jobs: 0,
        processing_jobs: 1,
        success_jobs: 1,
        failed_jobs: 0,
        timeout_jobs: 0,
        stalled_jobs: 0,
        active_languages: 1,
    },
    generation: {
        summary: {
            runs_total: 0,
            active_runs: 0,
            pending_runs: 0,
            success_runs: 0,
            failed_runs: 0,
            cancelled_runs: 0,
            artifacts_total: 0,
        },
        metrics: [],
        recent: [],
    },
    services: [
        {
            key: 'api',
            name: 'API Server',
            status: 'up' as const,
            detail: 'Current request served by API server',
        },
        {
            key: 'minio',
            name: 'MinIO/S3',
            status: 'degraded' as const,
            detail: 'Bucket missing',
            port: 9001,
        },
    ],
    metrics: [
        {
            key: 'http_rps',
            label: 'API request rate',
            value: 1.25,
            unit: 'req/s',
            query: 'sum(rate(codescalpel_http_requests_total[5m]))',
            available: true,
        },
    ],
    worker_pools: [
        {
            language: 'go',
            pool_size: 2,
            busy: 1,
            target: 2,
            queue_depth: 3,
            available: true,
        },
    ],
    jobs: {
        by_status: [],
        by_language: [],
        recent: [],
        stalled: [],
    },
    links: [
        {
            label: 'Neo4j Browser',
            port: 7474,
            description: 'Inspect graph data and run Cypher queries',
        },
    ],
}

const messagesByLocale = {
    en: enMessages,
    zh: zhMessages,
}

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

function renderPage(locale: 'en' | 'zh') {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: {
                retry: false,
            },
        },
    })

    // __items 是自建 i18n wrapper 的数组约定，next-intl 类型需在 Provider 边界转换。
    return render(
        <NextIntlClientProvider locale={locale} messages={messagesByLocale[locale] as unknown as AbstractIntlMessages}>
            <I18nProvider>
                <QueryClientProvider client={queryClient}>
                    <TasksServicesPage />
                </QueryClientProvider>
            </I18nProvider>
        </NextIntlClientProvider>
    )
}

function expectTextVisible(text: string) {
    expect(screen.getAllByText(text).length).toBeGreaterThan(0)
}

// 指标卡改用 StatTile 后，单位与数值合并成单一文本（如「3.20 请求/秒」）——用子串匹配。
function expectTextFragment(text: string) {
    expect(screen.getAllByText((content) => content.includes(text)).length).toBeGreaterThan(0)
}

describe('/tasks/services i18n', () => {
    afterEach(() => {
        window.localStorage.clear()
        vi.clearAllMocks()
    })

    it('localizes API-provided service, link, metric, status, and unit text in Chinese', async () => {
        vi.mocked(api.observability.get).mockResolvedValue(overviewFixture)

        const { container } = renderPage('zh')

        expect(await screen.findByText('当前请求由 API 服务处理')).toBeTruthy()
        expectTextVisible('API 服务')
        expectTextVisible('正常')
        expectTextVisible('Bucket 缺失')
        expectTextVisible('降级')
        expectTextVisible('Neo4j 浏览器')
        expectTextVisible('检查图数据并执行 Cypher 查询')
        expectTextVisible('API 请求速率')
        expectTextFragment('请求/秒')
        // T9-G 新增：MinIO 无 canonical url 仅有 port → 明示「推断地址」；PromQL 折叠面板
        expectTextVisible('打开推断地址')
        expectTextVisible('PromQL 查询')

        await waitFor(() => {
            expect(container.textContent).not.toContain('Current request served by API server')
            expect(container.textContent).not.toContain('Inspect graph data and run Cypher queries')
            expect(container.textContent).not.toContain('API request rate')
            expect(container.textContent).not.toContain('req/s')
        })
    })

    it('keeps the existing English text in English locale', async () => {
        vi.mocked(api.observability.get).mockResolvedValue(overviewFixture)

        renderPage('en')

        expect(await screen.findByText('Current request served by API server')).toBeTruthy()
        expectTextVisible('API Server')
        expectTextVisible('up')
        expectTextVisible('Neo4j Browser')
        expectTextVisible('Inspect graph data and run Cypher queries')
        expectTextVisible('API request rate')
        expectTextFragment('req/s')
        expectTextVisible('Open inferred address')
        expectTextVisible('PromQL query')
    })

    it('keeps the new T9-G observability keys identical and non-empty across all six locales', () => {
        const newKeys = ['ariaOpenInferred', 'ariaOpenNamed', 'internalService', 'linkUnavailable', 'openInferred', 'promqlQuery']
        const all: Record<string, Record<string, unknown>> = {
            en: enMessages.observability,
            zh: zhMessages.observability,
            'zh-TW': zhTwMessages.observability,
            ja: jaMessages.observability,
            ko: koMessages.observability,
            ru: ruMessages.observability,
        }

        const flatten = (obj: Record<string, unknown>, prefix = ''): string[] =>
            Object.entries(obj).flatMap(([key, value]) =>
                value && typeof value === 'object' && !Array.isArray(value)
                    ? flatten(value as Record<string, unknown>, `${prefix}${key}.`)
                    : [`${prefix}${key}`],
            )

        const enKeys = flatten(enMessages.observability as Record<string, unknown>).sort()
        for (const [locale, observability] of Object.entries(all)) {
            expect(flatten(observability).sort(), locale).toEqual(enKeys)
            for (const key of newKeys) {
                const value = (observability as Record<string, unknown>)[key]
                expect(typeof value, `${locale}.observability.${key}`).toBe('string')
                expect((value as string).trim().length, `${locale}.observability.${key}`).toBeGreaterThan(0)
            }
        }
    })
})
