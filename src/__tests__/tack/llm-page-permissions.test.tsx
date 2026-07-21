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
    useI18n: () => {
        const messages: Record<string, string> = {
        'tack.llm.title': 'LLM Configuration',
        'tack.llm.flags': 'Feature Flags',
        'tack.llm.adminOnlyRuntimeConfig': ADMIN_MESSAGE,
        'tack.llm.loadErrorTitle': 'Failed to load LLM configuration',
        'tack.llm.loadErrorDescription': 'The runtime configuration could not be retrieved. Check your connection and try again.',
        'tack.llm.retry': 'Retry',
        'tack.llm.toolRoutesErrorTitle': 'Failed to load tool routes',
        'tack.llm.toolRoutesErrorDescription': 'Tool-level routing could not be retrieved. The rest of this page remains available.',
        'tack.llm.agentRoutingTitle': 'Agent Routing',
        'tack.llm.agentRoutingDescription': 'Routes agent components (loop, planner, and others) to providers.',
        'tack.llm.toolRoutingTitle': 'Tool Routing',
        'tack.llm.toolRoutingDescription': 'Routes individual tools to providers, overriding the default route.',
        'tack.llm.rowScopeHint': 'While saving, only the row being changed is disabled.',
        'tack.llm.save': 'Save',
        'tack.llm.saving': 'Saving',
        'tack.llm.reset': 'Reset',
        'tack.llm.groupConnection': 'Connection',
        'tack.llm.groupRuntime': 'Runtime',
        'tack.llm.groupDimensions': 'Dimensions',
        'tack.llm.validationPositiveInteger': 'Must be a positive integer.',
        'tack.llm.validationTemperatureRange': 'Must be between 0 and 2.',
        'tack.llm.loadingDescription': 'Loading runtime configuration.',
        'tack.llm.pageDescription': 'Models, embeddings, routing, and execution switches.',
        'tack.llm.tileGeneration': 'Generation',
        'tack.llm.tileEmbedding': 'Embedding',
        'tack.llm.tileDefaultRoute': 'Default Route',
        'tack.llm.tileTokens': 'Tokens',
        'tack.llm.statusUnbound': 'unbound',
        'tack.llm.generationTitle': 'Generation Model',
        'tack.llm.embeddingTitle': 'Embedding / RAG',
        'tack.llm.badgeConfigured': 'configured',
        'tack.llm.badgeMissingKey': 'missing key',
        'tack.llm.fieldProvider': 'Provider',
        'tack.llm.fieldModel': 'Model',
        'tack.llm.fieldBaseUrl': 'Base URL',
        'tack.llm.fieldApiKey': 'API Key',
        'tack.llm.fieldMaxTokens': 'Max Tokens',
        'tack.llm.fieldTemperature': 'Temperature',
        'tack.llm.fieldTimeout': 'Timeout',
        'tack.llm.fieldContextWindow': 'Context Window',
        'tack.llm.fieldDimensions': 'Dimensions',
        'tack.llm.fieldSendDimensions': 'Send dimensions',
        'tack.llm.providerCustom': 'Custom',
        'tack.llm.providersCount': '{count} providers',
        'tack.llm.noRoutableProviders': 'No routable providers',
        'tack.llm.noFeatureFlags': 'No feature flags',
        'tack.llm.componentLoop': 'Agent Loop',
        'tack.llm.componentPlanner': 'Planner',
        'tack.llm.componentSynthesizer': 'Synthesizer',
        'tack.llm.componentEvaluator': 'Evaluator',
        'tack.llm.componentRelay': 'Session Relay',
        'tack.llm.executionTitle': 'Execution',
        'tack.llm.execMaxSteps': 'Max Steps',
        'tack.llm.execStepTimeout': 'Step Timeout',
        'tack.llm.execMaxTimeout': 'Max Timeout',
        'tack.llm.execMaxParallel': 'Max Parallel',
        'tack.llm.execMemory': 'Memory',
        'tack.llm.execEvaluation': 'Evaluation',
        'tack.llm.enabled': 'Enabled',
        'tack.llm.disabled': 'Disabled',
        'tack.llm.durationHours': '{count}h',
        'tack.llm.durationMinutes': '{count} min',
        'tack.llm.durationSeconds': '{count}s',
        'tack.llm.secretKeepPlaceholder': 'leave blank to keep',
        'tack.llm.saveFailed': 'Save failed',
        'tack.llm.updateFailed': 'Update failed',
        'tack.llm.bindingUpdateFailed': 'Binding update failed',
        'tack.llm.toolRouteUpdateFailed': 'Tool route update failed',
        'tack.llm.toastGenerationSaved': 'Generation configuration saved',
        'tack.llm.toastEmbeddingSaved': 'Embedding configuration saved',
        'tack.llm.toastFlagUpdated': 'Flag {key} updated',
        'tack.llm.toastBindingsUpdated': 'Provider bindings updated',
        'tack.llm.toastToolRouteUpdated': 'Tool route updated',
        }
        return {
            locale: 'en',
            t: (key: string, vars?: Record<string, string | number>) =>
                (messages[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(vars?.[name] ?? `{${name}}`)),
        }
    },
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
            return within(root).getByRole('switch') as HTMLButtonElement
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
    if (surface === 'generation' || surface === 'embedding') {
        // dirty gating 下 pristine 表单的 Save 不可点，先制造一处有效编辑。
        fireEvent.change(within(surfaceRoot(surface)).getByLabelText('Model'), { target: { value: 'edited-model' } })
        fireEvent.click(surfaceControl(surface))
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

    it('renders a page-level error state without forms or status when the main config query fails', async () => {
        mocks.getConfig.mockRejectedValue(new Error('config boom'))
        renderPage()

        const alert = await screen.findByRole('alert')
        expect(within(alert).getByText('Failed to load LLM configuration')).not.toBeNull()
        expect(within(alert).getByText('config boom')).not.toBeNull()
        // 不渲染表单、分区或状态磁贴的默认陈旧值。
        expect(screen.queryByRole('heading', { name: 'Generation Model' })).toBeNull()
        expect(screen.queryByRole('heading', { name: 'Feature Flags' })).toBeNull()
        expect(screen.queryByText('openai / gpt-4o')).toBeNull()

        mocks.getConfig.mockResolvedValue(configResponse)
        fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
        await screen.findByRole('heading', { name: 'Generation Model' })
        expect(screen.queryByRole('alert')).toBeNull()
    })

    it('renders an inline tool-routes error while the rest of the page stays visible', async () => {
        mocks.getToolRoutes.mockRejectedValue(new Error('routes boom'))
        renderPage()

        await screen.findByRole('heading', { name: 'Generation Model' })
        await screen.findByRole('heading', { name: 'Tool Routing' })
        const section = sectionByHeading('Tool Routing')
        const alert = within(section).getByRole('alert')
        expect(within(alert).getByText('Failed to load tool routes')).not.toBeNull()
        expect(within(alert).getByText('routes boom')).not.toBeNull()
        // 失败不等于空态，其余分区保持可见。
        expect(screen.getByRole('heading', { name: 'Embedding / RAG' })).not.toBeNull()
        expect(screen.getByRole('heading', { name: 'Agent Routing' })).not.toBeNull()
        expect(screen.getByRole('heading', { name: 'Execution' })).not.toBeNull()
        expect(screen.getByRole('heading', { name: 'Feature Flags' })).not.toBeNull()

        mocks.getToolRoutes.mockResolvedValue(toolRoutesResponse)
        fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
        await within(section).findByRole('combobox', { name: 'web_search' })
        expect(within(section).queryByRole('alert')).toBeNull()
    })

    it('exposes role=switch with aria-checked on the embedding toggle and feature flags', async () => {
        renderPage()
        await waitForWritableSurfaces()

        const toggle = within(formByHeading('Embedding / RAG')).getByRole('switch', { name: 'Send dimensions' })
        expect(toggle.getAttribute('aria-checked')).toBe('true')

        const flagSwitch = within(sectionByHeading('Feature Flags')).getByRole('switch', { name: 'trace_enabled' })
        expect(flagSwitch.getAttribute('aria-checked')).toBe('true')

        expect(sectionByHeading('Feature Flags').id).toBe('flags')
    })

    it('disables only the pending binding row while a binding mutation is in flight', async () => {
        mocks.getConfig.mockResolvedValue({
            ...configResponse,
            bindings: {
                loop: { provider: 'openai', model: 'gpt-4o' },
                planner: { provider: 'openai', model: 'gpt-4o' },
            },
        })
        mocks.updateProviderBindings.mockImplementation(() => new Promise(() => {}))
        renderPage()
        // 多行场景不能用 waitForWritableSurfaces（其单控件 helper 假定每区仅一个控件）。
        await screen.findByRole('heading', { name: 'Tool Routing' })
        const section = sectionByHeading('Agent Routing')
        await within(section).findByRole('combobox', { name: 'Planner' })
        fireEvent.change(within(section).getByRole('combobox', { name: 'Agent Loop' }), { target: { value: 'qwen' } })

        await waitFor(() => expect(mocks.updateProviderBindings).toHaveBeenCalledWith({ loop: 'qwen' }))
        expect((within(section).getByRole('combobox', { name: 'Agent Loop' }) as HTMLSelectElement).disabled).toBe(true)
        expect((within(section).getByRole('combobox', { name: 'Planner' }) as HTMLSelectElement).disabled).toBe(false)
        expect((within(sectionByHeading('Tool Routing')).getByRole('combobox', { name: 'web_search' }) as HTMLSelectElement).disabled).toBe(false)
    })

    it('disables only the pending tool row while a tool-route mutation is in flight', async () => {
        mocks.getToolRoutes.mockResolvedValue({
            routable_tools: ['web_search', 'read_file'],
            routes: {
                web_search: { provider: 'openai', model: 'gpt-4o' },
                read_file: { provider: 'openai', model: 'gpt-4o' },
            },
        })
        mocks.updateToolRoutes.mockImplementation(() => new Promise(() => {}))
        renderPage()
        await screen.findByRole('heading', { name: 'Tool Routing' })
        const section = sectionByHeading('Tool Routing')
        await within(section).findByRole('combobox', { name: 'read_file' })
        fireEvent.change(within(section).getByRole('combobox', { name: 'web_search' }), { target: { value: 'qwen' } })

        await waitFor(() => expect(mocks.updateToolRoutes).toHaveBeenCalledWith({ web_search: 'qwen' }))
        expect((within(section).getByRole('combobox', { name: 'web_search' }) as HTMLSelectElement).disabled).toBe(true)
        expect((within(section).getByRole('combobox', { name: 'read_file' }) as HTMLSelectElement).disabled).toBe(false)
        expect((within(sectionByHeading('Agent Routing')).getByRole('combobox', { name: 'Agent Loop' }) as HTMLSelectElement).disabled).toBe(false)
    })

    it('disables only the pending flag while a flag mutation is in flight', async () => {
        mocks.getConfig.mockResolvedValue({
            ...configResponse,
            feature_flags: { trace_enabled: true, stream_ui: false },
        })
        mocks.updateFlag.mockImplementation(() => new Promise(() => {}))
        renderPage()
        await screen.findByRole('heading', { name: 'Feature Flags' })
        const section = sectionByHeading('Feature Flags')
        await within(section).findByRole('switch', { name: 'stream_ui' })
        fireEvent.click(within(section).getByRole('switch', { name: 'trace_enabled' }))

        await waitFor(() => expect(mocks.updateFlag).toHaveBeenCalledWith('trace_enabled', false))
        expect((within(section).getByRole('switch', { name: 'trace_enabled' }) as HTMLButtonElement).disabled).toBe(true)
        expect((within(section).getByRole('switch', { name: 'stream_ui' }) as HTMLButtonElement).disabled).toBe(false)
    })

    it('gates generation Save on dirty state and max_tokens validation', async () => {
        renderPage()
        await screen.findByRole('heading', { name: 'Tool Routing' })
        const form = formByHeading('Generation Model')
        const save = () => within(form).getByRole('button', { name: 'Save' }) as HTMLButtonElement

        // pristine：未编辑不可提交
        expect(save().disabled).toBe(true)

        // 有效编辑后可提交
        fireEvent.change(within(form).getByLabelText('Model'), { target: { value: 'gpt-4o-mini' } })
        expect(save().disabled).toBe(false)

        // max_tokens 非法：内联错误 + aria-invalid/aria-describedby + 阻断提交
        const maxTokens = within(form).getByLabelText('Max Tokens')
        fireEvent.change(maxTokens, { target: { value: '0' } })
        expect(save().disabled).toBe(true)
        expect(maxTokens.getAttribute('aria-invalid')).toBe('true')
        const errorText = within(form).getByText('Must be a positive integer.')
        expect(maxTokens.getAttribute('aria-describedby')).toBe(errorText.id)
    })

    it('gates embedding Save on dirty state and dimensions validation', async () => {
        renderPage()
        await screen.findByRole('heading', { name: 'Tool Routing' })
        const form = formByHeading('Embedding / RAG')
        const save = () => within(form).getByRole('button', { name: 'Save' }) as HTMLButtonElement

        expect(save().disabled).toBe(true)

        fireEvent.change(within(form).getByLabelText('Model'), { target: { value: 'text-embedding-3-small' } })
        expect(save().disabled).toBe(false)

        const dimensions = within(form).getByRole('spinbutton', { name: 'Dimensions' })
        fireEvent.change(dimensions, { target: { value: '-1' } })
        expect(save().disabled).toBe(true)
        expect(dimensions.getAttribute('aria-invalid')).toBe('true')
        const errorText = within(form).getByText('Must be a positive integer.')
        expect(dimensions.getAttribute('aria-describedby')).toBe(errorText.id)
    })

    it('keeps a dirty generation draft across refetch, and Reset restores the latest server snapshot', async () => {
        renderPage()
        await screen.findByRole('heading', { name: 'Tool Routing' })
        const form = formByHeading('Generation Model')
        const modelInput = within(form).getByLabelText('Model') as HTMLInputElement

        fireEvent.change(modelInput, { target: { value: 'dirty-model' } })
        expect(modelInput.value).toBe('dirty-model')

        // 服务器返回新快照；借 flag 保存成功触发 invalidate → refetch。
        mocks.getConfig.mockResolvedValue({
            ...configResponse,
            generation: { ...configResponse.generation, model: 'server-model-v2' },
        })
        fireEvent.click(within(sectionByHeading('Feature Flags')).getByRole('switch', { name: 'trace_enabled' }))
        await waitFor(() => expect(mocks.getConfig).toHaveBeenCalledTimes(2))
        // 插值 toast：{key} 被替换为实际 flag key
        expect(toastMocks.success).toHaveBeenCalledWith('Flag trace_enabled updated')

        // 脏草稿不被 refetch 覆盖
        expect(modelInput.value).toBe('dirty-model')

        fireEvent.click(within(form).getByRole('button', { name: 'Reset' }))
        expect(modelInput.value).toBe('server-model-v2')
        expect((within(form).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    })

    it('does not revert edited generation fields to the stale pre-save snapshot right after save success', async () => {
        // 第二次 getConfig（invalidate 触发的 refetch）挂起，模拟 refetch 未返回的陈旧窗口。
        mocks.getConfig.mockResolvedValueOnce(configResponse).mockImplementation(() => new Promise(() => {}))
        renderPage()
        await screen.findByRole('heading', { name: 'Tool Routing' })
        const form = formByHeading('Generation Model')
        const modelInput = within(form).getByLabelText('Model') as HTMLInputElement
        const keyInput = within(form).getByLabelText(/API Key/) as HTMLInputElement

        fireEvent.change(modelInput, { target: { value: 'edited-model' } })
        fireEvent.change(keyInput, { target: { value: 'sk-secret' } })
        fireEvent.click(within(form).getByRole('button', { name: 'Save' }))

        await waitFor(() => expect(mocks.updateGenerationConfig).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(toastMocks.success).toHaveBeenCalled())

        // refetch 仍 pending：草稿不得回退到保存前的 gpt-4o；api_key 清空；Save 禁用。
        expect(modelInput.value).toBe('edited-model')
        expect(keyInput.value).toBe('')
        expect((within(form).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    })

    it('does not revert edited embedding fields to the stale pre-save snapshot right after save success', async () => {
        mocks.getConfig.mockResolvedValueOnce(configResponse).mockImplementation(() => new Promise(() => {}))
        renderPage()
        await screen.findByRole('heading', { name: 'Tool Routing' })
        const form = formByHeading('Embedding / RAG')
        const modelInput = within(form).getByLabelText('Model') as HTMLInputElement
        const keyInput = within(form).getByLabelText(/API Key/) as HTMLInputElement

        fireEvent.change(modelInput, { target: { value: 'edited-embedding-model' } })
        fireEvent.change(keyInput, { target: { value: 'sk-secret' } })
        fireEvent.click(within(form).getByRole('button', { name: 'Save' }))

        await waitFor(() => expect(mocks.updateEmbeddingConfig).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(toastMocks.success).toHaveBeenCalled())

        expect(modelInput.value).toBe('edited-embedding-model')
        expect(keyInput.value).toBe('')
        expect((within(form).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    })

    it('treats an API key edit as dirty and clears the secret field on Reset', async () => {
        renderPage()
        await screen.findByRole('heading', { name: 'Tool Routing' })
        const form = formByHeading('Generation Model')
        const keyInput = within(form).getByLabelText(/API Key/) as HTMLInputElement

        fireEvent.change(keyInput, { target: { value: 'sk-new-secret' } })
        expect((within(form).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false)

        fireEvent.click(within(form).getByRole('button', { name: 'Reset' }))
        expect(keyInput.value).toBe('')
        expect((within(form).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    })

    it('renders accessible field groups for generation and embedding forms', async () => {
        renderPage()
        await screen.findByRole('heading', { name: 'Tool Routing' })

        const genForm = formByHeading('Generation Model')
        expect(within(genForm).getByRole('group', { name: 'Connection' })).not.toBeNull()
        expect(within(genForm).getByRole('group', { name: 'Runtime' })).not.toBeNull()

        const embForm = formByHeading('Embedding / RAG')
        expect(within(embForm).getByRole('group', { name: 'Connection' })).not.toBeNull()
        expect(within(embForm).getByRole('group', { name: 'Dimensions' })).not.toBeNull()
    })
})
