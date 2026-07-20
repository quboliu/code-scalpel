import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LLMConfigPage from '@/app/(dashboard)/tack/llm/page'
import { ApiError } from '@/lib/api'

const mocks = vi.hoisted(() => ({
    getConfig: vi.fn(),
    getToolRoutes: vi.fn(),
    updateGenerationConfig: vi.fn(),
    updateEmbeddingConfig: vi.fn(),
    updateFlag: vi.fn(),
    updateProviderBindings: vi.fn(),
    updateToolRoutes: vi.fn(),
}))

const toastMocks = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))

vi.mock('@/lib/api', async () => {
    const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    return {
        ...actual,
        api: {
            ...actual.api,
            agent: { ...actual.api.agent, ...mocks },
        },
    }
})

vi.mock('sonner', () => ({ toast: toastMocks }))

const ADMIN_MESSAGE = 'Only platform administrators can modify runtime configuration.'

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'tack.llm.title': 'LLM Configuration',
            'tack.llm.flags': 'Feature Flags',
            'tack.llm.adminOnlyRuntimeConfig': ADMIN_MESSAGE,
        } as Record<string, string>)[key] ?? key,
    }),
}))

const configResponse = {
    config_source: 'runtime',
    config_updated_at: '2026-07-20T00:00:00Z',
    generation: {
        provider: 'openai',
        model: 'gpt-4o',
        base_url: 'https://api.openai.com/v1',
        api_key_masked: 'sk-***',
        configured: true,
        max_tokens: 4000,
        temperature: 0.2,
        timeout: '90s',
        context_window_size: 128000,
    },
    embedding: {
        provider: 'openai',
        model: 'text-embedding-3-large',
        base_url: 'https://api.openai.com/v1',
        api_key_masked: 'sk-***',
        configured: true,
        dimensions: 3072,
        send_dimensions: true,
    },
    providers: [
        { name: 'openai', model: 'gpt-4o', available: true },
        { name: 'qwen', model: 'qwen-max', available: true },
    ],
    bindings: { loop: { provider: 'openai', model: 'gpt-4o' } },
    default_provider: 'openai',
    feature_flags: { trace_enabled: true },
    token_stats: { total_input: 1200, total_output: 800 },
    agent: {
        max_steps: 12,
        step_timeout: '30s',
        max_timeout: '5m0s',
        max_parallel: 4,
        memory_enabled: true,
        enable_evaluation: true,
    },
}

const toolRoutesResponse = {
    routable_tools: ['web_search'],
    routes: { web_search: { provider: 'openai', model: 'gpt-4o' } },
}

type Surface = 'generation' | 'embedding' | 'bindings' | 'toolRoutes' | 'flags'

const surfaces: Surface[] = ['generation', 'embedding', 'bindings', 'toolRoutes', 'flags']

let queryClient: QueryClient | undefined

function renderPage() {
    queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    })
    return render(
        <QueryClientProvider client={queryClient}>
            <LLMConfigPage />
        </QueryClientProvider>,
    )
}

function formByHeading(name: string) {
    const form = screen.getByRole('heading', { name }).closest('form')
    if (!(form instanceof HTMLFormElement)) throw new Error(`Missing form for ${name}`)
    return form
}

function sectionByHeading(name: string) {
    const section = screen.getByRole('heading', { name }).closest('section')
    if (!(section instanceof HTMLElement)) throw new Error(`Missing section for ${name}`)
    return section
}

function surfaceRoot(surface: Surface) {
    switch (surface) {
        case 'generation': return formByHeading('Generation Model')
        case 'embedding': return formByHeading('Embedding / RAG')
        case 'bindings': return sectionByHeading('Agent Routing')
        case 'toolRoutes': return sectionByHeading('Tool Routing')
        case 'flags': return sectionByHeading('Feature Flags')
    }
}

function surfaceControl(surface: Surface) {
    const root = surfaceRoot(surface)
    switch (surface) {
        case 'generation':
        case 'embedding':
            return within(root).getByRole('button', { name: 'Save' }) as HTMLButtonElement
        case 'bindings':
        case 'toolRoutes':
            return within(root).getByRole('combobox') as HTMLSelectElement
        case 'flags':
            return within(root).getByRole('button') as HTMLButtonElement
    }
}

function surfaceIsLocked(surface: Surface) {
    const root = surfaceRoot(surface)
    if (surface === 'generation' || surface === 'embedding') {
        const fields = root.querySelector('fieldset')
        if (!(fields instanceof HTMLFieldSetElement)) throw new Error(`Missing fieldset for ${surface}`)
        return fields.disabled && surfaceControl(surface).disabled
    }
    return surfaceControl(surface).disabled
}

function mutationFor(surface: Surface) {
    switch (surface) {
        case 'generation': return mocks.updateGenerationConfig
        case 'embedding': return mocks.updateEmbeddingConfig
        case 'bindings': return mocks.updateProviderBindings
        case 'toolRoutes': return mocks.updateToolRoutes
        case 'flags': return mocks.updateFlag
    }
}

function trigger(surface: Surface) {
    const control = surfaceControl(surface)
    if (surface === 'bindings' || surface === 'toolRoutes') {
        fireEvent.change(control, { target: { value: 'qwen' } })
        return
    }
    fireEvent.click(control)
}

async function waitForWritableSurfaces() {
    await screen.findByRole('heading', { name: 'Tool Routing' })
    for (const surface of surfaces) expect(surfaceIsLocked(surface)).toBe(false)
}

describe('LLMConfigPage runtime configuration permissions', () => {
    beforeEach(() => {
        mocks.getConfig.mockReset().mockResolvedValue(configResponse)
        mocks.getToolRoutes.mockReset().mockResolvedValue(toolRoutesResponse)
        mocks.updateGenerationConfig.mockReset().mockResolvedValue({ status: 'updated' })
        mocks.updateEmbeddingConfig.mockReset().mockResolvedValue({ status: 'updated' })
        mocks.updateFlag.mockReset().mockResolvedValue({ status: 'updated' })
        mocks.updateProviderBindings.mockReset().mockResolvedValue({ status: 'updated' })
        mocks.updateToolRoutes.mockReset().mockResolvedValue({ status: 'updated' })
        toastMocks.success.mockReset()
        toastMocks.error.mockReset()
    })

    afterEach(() => {
        cleanup()
        queryClient?.clear()
        queryClient = undefined
    })

    it.each(surfaces)('locks only the %s surface after its first real 403', async (target) => {
        mutationFor(target).mockRejectedValueOnce(new ApiError(403, 'Forbidden'))
        renderPage()
        await waitForWritableSurfaces()

        trigger(target)

        await waitFor(() => expect(mutationFor(target)).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(surfaceIsLocked(target)).toBe(true))
        for (const surface of surfaces) {
            expect(surfaceIsLocked(surface)).toBe(surface === target)
        }
        expect(within(surfaceRoot(target)).getByText(ADMIN_MESSAGE)).not.toBeNull()
        expect(screen.getAllByText(ADMIN_MESSAGE)).toHaveLength(1)
        expect(toastMocks.error).toHaveBeenCalledWith(ADMIN_MESSAGE)
    })

    it('keeps earlier section locks when a later section also receives a 403', async () => {
        mocks.updateGenerationConfig.mockRejectedValueOnce(new ApiError(403, 'Forbidden'))
        mocks.updateProviderBindings.mockRejectedValueOnce(new ApiError(403, 'Forbidden'))
        renderPage()
        await waitForWritableSurfaces()

        trigger('generation')
        await waitFor(() => expect(surfaceIsLocked('generation')).toBe(true))
        trigger('bindings')
        await waitFor(() => expect(surfaceIsLocked('bindings')).toBe(true))

        expect(surfaceIsLocked('generation')).toBe(true)
        expect(surfaceIsLocked('bindings')).toBe(true)
        expect(surfaceIsLocked('embedding')).toBe(false)
        expect(surfaceIsLocked('toolRoutes')).toBe(false)
        expect(surfaceIsLocked('flags')).toBe(false)
        expect(screen.getAllByText(ADMIN_MESSAGE)).toHaveLength(2)
        expect(toastMocks.error).toHaveBeenCalledTimes(2)
    })

    it('does not lock any surface when a mutation fails with a non-403 error', async () => {
        mocks.updateGenerationConfig.mockRejectedValueOnce(new ApiError(500, 'Runtime store unavailable'))
        renderPage()
        await waitForWritableSurfaces()

        trigger('generation')

        await waitFor(() => expect(toastMocks.error).toHaveBeenCalledWith('Runtime store unavailable'))
        for (const surface of surfaces) expect(surfaceIsLocked(surface)).toBe(false)
        expect(screen.queryByText(ADMIN_MESSAGE)).toBeNull()
    })
})
