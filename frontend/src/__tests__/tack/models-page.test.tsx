import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ModelsPage from '@/app/(dashboard)/tack/models/page'
import { buildExport, parseImport, removeEntryEverywhere, type ModelsSnapshot } from '@/app/(dashboard)/tack/models/lib/registry'
import enMessages from '../../../messages/en.json'

const mocks = vi.hoisted(() => ({ getConfig: vi.fn() }))
const toastMocks = vi.hoisted(() => {
    const toast = vi.fn() as ReturnType<typeof vi.fn> & { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> }
    toast.success = vi.fn()
    toast.error = vi.fn()
    return { toast }
})

vi.mock('@/lib/api', async () => {
    const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    return { ...actual, api: { ...actual.api, agent: { ...actual.api.agent, ...mocks } } }
})

vi.mock('sonner', () => ({ toast: toastMocks.toast }))

// i18n mock 直接读取真实 en messages（含 {var} 插值），任何缺失 key 都会以 key 原形暴露。
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => {
            let cursor: unknown = enMessages
            for (const part of key.split('.')) {
                if (!cursor || typeof cursor !== 'object') return key
                cursor = (cursor as Record<string, unknown>)[part]
            }
            if (typeof cursor !== 'string') return key
            return cursor.replace(/\{(\w+)\}/g, (_, name) => String(vars?.[name] ?? `{${name}}`))
        },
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
        { name: 'deepseek', model: 'deepseek-chat', available: false },
    ],
    bindings: {},
    default_provider: 'openai',
    feature_flags: {},
    token_stats: { total_input: 0, total_output: 0 },
    agent: { max_steps: 12, step_timeout: '30s', max_timeout: '5m0s', max_parallel: 4, memory_enabled: true, enable_evaluation: true },
}

const POOL_KEY = 'cs-model-pool'
const BINDING_KEY = 'cs-fn-bindings'
const DEFAULTS_KEY = 'cs-cap-defaults'

function seed(snapshot: Partial<ModelsSnapshot>) {
    localStorage.setItem(POOL_KEY, JSON.stringify(snapshot.localPool ?? []))
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify(snapshot.capDefaults ?? {}))
    localStorage.setItem(BINDING_KEY, JSON.stringify(snapshot.bindings ?? {}))
}

function readStorage(): ModelsSnapshot {
    return {
        localPool: JSON.parse(localStorage.getItem(POOL_KEY) ?? '[]'),
        capDefaults: JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? '{}'),
        bindings: JSON.parse(localStorage.getItem(BINDING_KEY) ?? '{}'),
    }
}

let queryClient: QueryClient | undefined

function renderPage() {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    return render(
        <QueryClientProvider client={queryClient}>
            <ModelsPage />
        </QueryClientProvider>,
    )
}

async function renderLoaded(snapshot: Partial<ModelsSnapshot> = {}) {
    seed(snapshot)
    renderPage()
    await screen.findByTestId('models-backend-list')
}

function readBlobText(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsText(blob)
    })
}

function importFile(content: string) {
    const input = screen.getByTestId('models-import-input')
    fireEvent.change(input, { target: { files: [new File([content], 'blueprint.json', { type: 'application/json' })] } })
}

describe('ModelsPage (T6-E)', () => {
    beforeEach(() => {
        localStorage.clear()
        mocks.getConfig.mockReset().mockResolvedValue(configResponse)
        toastMocks.toast.mockReset()
        toastMocks.toast.success.mockReset()
        toastMocks.toast.error.mockReset()
    })

    afterEach(() => {
        cleanup()
        queryClient?.clear()
        queryClient = undefined
        vi.restoreAllMocks()
    })

    it('shows a skeleton in the backend section while getConfig is pending, without faking an empty state', async () => {
        mocks.getConfig.mockImplementation(() => new Promise(() => {}))
        seed({ localPool: [{ id: 'local:a', provider: 'deepseek', model: 'deepseek-chat', caps: ['chat'], origin: 'local' }] })
        renderPage()

        expect(screen.getByTestId('models-backend-loading')).not.toBeNull()
        expect(screen.queryByTestId('models-backend-error')).toBeNull()
        // loading 不等于空态：不误渲染「无条目」空文案，本地蓝图区照常可用。
        expect(screen.queryByText('No entries for this capability')).toBeNull()
        expect(screen.getByTestId('models-local-list')).not.toBeNull()
        expect(screen.getByTestId('pool-entry-local:a')).not.toBeNull()
        expect(screen.getByTestId('models-add-btn')).not.toBeNull()
    })

    it('shows a retryable ErrorState in the backend section on getConfig failure while the local blueprint stays usable', async () => {
        mocks.getConfig.mockRejectedValue(new Error('config boom'))
        seed({ localPool: [{ id: 'local:a', provider: 'deepseek', model: 'deepseek-chat', caps: ['chat'], origin: 'local' }] })
        renderPage()

        const alert = await screen.findByRole('alert')
        expect(within(alert).getByText('Failed to load runtime configuration')).not.toBeNull()
        expect(within(alert).getByText('config boom')).not.toBeNull()
        // 本地蓝图区仍可用，不是整页假空。
        expect(screen.getByTestId('models-local-list')).not.toBeNull()
        expect(screen.getByTestId('pool-entry-local:a')).not.toBeNull()
        expect(screen.getByTestId('models-add-btn')).not.toBeNull()
        expect(screen.getByTestId('models-export-btn')).not.toBeNull()
        expect(screen.getByTestId('models-import-btn')).not.toBeNull()

        mocks.getConfig.mockResolvedValue(configResponse)
        fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
        await screen.findByTestId('models-backend-list')
        expect(screen.queryByRole('alert')).toBeNull()
        expect(screen.getAllByText('openai / gpt-4o').length).toBeGreaterThan(0)
    })

    it('shows honest staged counts for local pool entries, capability defaults and bindings', async () => {
        await renderLoaded({
            localPool: [
                { id: 'local:a', provider: 'deepseek', model: 'deepseek-chat', caps: ['chat'], origin: 'local' },
                { id: 'local:b', provider: 'qwen', model: 'qwen-vl', caps: ['vision'], origin: 'local' },
            ],
            capDefaults: { chat: 'local:a' },
            bindings: { 'cody.chat': { modelId: 'local:a', params: {} } },
        })
        expect(screen.getByTestId('models-staged-counts').textContent).toBe(
            'Staged locally: 2 pool entries · 1 capability defaults · 1 feature bindings',
        )
    })

    it('adds a local entry and persists it to cs-model-pool', async () => {
        await renderLoaded()
        fireEvent.click(screen.getByTestId('models-add-btn'))
        const form = screen.getByTestId('models-add-form')
        fireEvent.change(within(form).getByPlaceholderText('provider (e.g. openai / deepseek)'), { target: { value: 'deepseek' } })
        fireEvent.change(within(form).getByPlaceholderText('model (e.g. gpt-4o)'), { target: { value: 'deepseek-chat' } })
        fireEvent.click(within(form).getByRole('button', { name: 'Save (local)' }))

        const stored = readStorage().localPool
        expect(stored).toHaveLength(1)
        expect(stored[0]).toMatchObject({ provider: 'deepseek', model: 'deepseek-chat', caps: ['chat'], origin: 'local' })
        expect(screen.getAllByText('deepseek / deepseek-chat').length).toBeGreaterThan(0)
    })

    it('sets an explicit capability default, persists it and marks the chip as default', async () => {
        await renderLoaded({
            localPool: [{ id: 'local:a', provider: 'deepseek', model: 'deepseek-chat', caps: ['chat'], origin: 'local' }],
        })
        const entry = screen.getByTestId('pool-entry-local:a')
        const chatChip = within(entry).getByRole('button', { name: 'Chat' })
        expect(chatChip.getAttribute('aria-pressed')).toBe('false')
        fireEvent.click(chatChip)

        expect(readStorage().capDefaults).toEqual({ chat: 'local:a' })
        expect(chatChip.getAttribute('aria-pressed')).toBe('true')
    })

    it('exposes the implicit default honestly on the function-point select', async () => {
        await renderLoaded()
        const card = screen.getByTestId('fn-cody.chat')
        const select = within(card).getByRole('combobox') as HTMLSelectElement
        // 未绑定时明确展示实际跟随的隐式默认（chat → backend:generation）。
        expect(select.options[0].textContent).toBe('default · openai/gpt-4o')

        fireEvent.change(select, { target: { value: 'backend:generation' } })
        expect(readStorage().bindings['cody.chat']).toMatchObject({ modelId: 'backend:generation' })
    })

    it('shows an honest unbound label when no default is available', async () => {
        await renderLoaded()
        // draw.vision 需要 vision 能力：默认池无候选，诚实显示无可用默认。
        const card = screen.getByTestId('fn-draw.vision')
        const select = within(card).getByRole('combobox') as HTMLSelectElement
        expect(select.options[0].textContent).toBe('unbound · no default available')
    })

    it('writes function binding params to cs-fn-bindings', async () => {
        await renderLoaded()
        const card = screen.getByTestId('fn-cody.chat')
        fireEvent.change(within(card).getByPlaceholderText('0.3'), { target: { value: '0.7' } })
        expect(readStorage().bindings['cody.chat']).toMatchObject({ params: { temperature: '0.7' } })
    })

    it('deletes a local entry, cleans all three stores, and undo restores the full snapshot', async () => {
        const snapshot: ModelsSnapshot = {
            localPool: [{ id: 'local:a', provider: 'deepseek', model: 'deepseek-chat', caps: ['chat'], origin: 'local' }],
            capDefaults: { chat: 'local:a' },
            bindings: { 'cody.chat': { modelId: 'local:a', params: { temperature: '0.5' } } },
        }
        await renderLoaded(snapshot)

        const entry = screen.getByTestId('pool-entry-local:a')
        fireEvent.click(within(entry).getByRole('button', { name: 'Remove' }))

        // 删除同步清理三处引用（params 保留、悬挂 modelId 移除）。
        expect(readStorage()).toEqual({
            localPool: [],
            capDefaults: {},
            bindings: { 'cody.chat': { params: { temperature: '0.5' } } },
        })
        expect(screen.queryByTestId('pool-entry-local:a')).toBeNull()

        // 8 秒 undo toast（sonner action）。
        expect(toastMocks.toast).toHaveBeenCalledTimes(1)
        const [message, options] = toastMocks.toast.mock.calls[0]
        expect(message).toBe('Removed deepseek/deepseek-chat')
        expect(options).toMatchObject({ duration: 8000, action: { label: 'Undo' } })

        act(() => options.action.onClick())
        expect(readStorage()).toEqual(snapshot)
        expect(screen.getByTestId('pool-entry-local:a')).not.toBeNull()
    })

    it('exports a v1 JSON snapshot consistent with all three localStorage keys', async () => {
        const snapshot: ModelsSnapshot = {
            localPool: [{ id: 'local:a', provider: 'deepseek', model: 'deepseek-chat', caps: ['chat'], origin: 'local' }],
            capDefaults: { chat: 'local:a' },
            bindings: { 'cody.chat': { modelId: 'local:a', params: {} } },
        }
        await renderLoaded(snapshot)

        const created: Blob[] = []
        vi.stubGlobal('URL', {
            ...URL,
            createObjectURL: vi.fn((blob: Blob) => {
                created.push(blob)
                return 'blob:mock'
            }),
            revokeObjectURL: vi.fn(),
        })
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

        fireEvent.click(screen.getByTestId('models-export-btn'))

        expect(created).toHaveLength(1)
        const parsed = JSON.parse(await readBlobText(created[0]))
        expect(parsed.schema).toBe('cs-models-blueprint')
        expect(parsed.version).toBe(1)
        expect(typeof parsed.exportedAt).toBe('string')
        expect(parsed.localPool).toEqual(snapshot.localPool)
        expect(parsed.capDefaults).toEqual(snapshot.capDefaults)
        expect(parsed.bindings).toEqual(snapshot.bindings)
        expect(toastMocks.toast.success).toHaveBeenCalledWith('Blueprint exported')
    })

    it('rejects malformed JSON and wrong-schema files without touching localStorage', async () => {
        await renderLoaded({ localPool: [{ id: 'local:a', provider: 'deepseek', model: 'deepseek-chat', caps: ['chat'], origin: 'local' }] })
        const before = [POOL_KEY, DEFAULTS_KEY, BINDING_KEY].map((key) => localStorage.getItem(key))

        importFile('{not json')
        await waitFor(() => expect(toastMocks.toast.error).toHaveBeenCalledTimes(1))
        importFile(JSON.stringify({ schema: 'wrong', version: 1 }))
        await waitFor(() => expect(toastMocks.toast.error).toHaveBeenCalledTimes(2))

        expect(toastMocks.toast.error).toHaveBeenCalledWith('Import rejected: not a valid v1 blueprint file. Nothing was changed.')
        expect(screen.queryByTestId('models-import-preview')).toBeNull()
        expect([POOL_KEY, DEFAULTS_KEY, BINDING_KEY].map((key) => localStorage.getItem(key))).toEqual(before)
    })

    it('rejects v1 files with invalid values (unknown capability, dangling model refs) without touching localStorage', async () => {
        await renderLoaded()
        const before = [POOL_KEY, DEFAULTS_KEY, BINDING_KEY].map((key) => localStorage.getItem(key))

        const badDefault = buildExport({ localPool: [], capDefaults: { vision: 'local:ghost' } as ModelsSnapshot['capDefaults'], bindings: {} })
        importFile(JSON.stringify(badDefault))
        await waitFor(() => expect(toastMocks.toast.error).toHaveBeenCalledTimes(1))

        const badParam = buildExport({ localPool: [], capDefaults: {}, bindings: { 'cody.chat': { params: { nope: '1' } as never } } })
        importFile(JSON.stringify(badParam))
        await waitFor(() => expect(toastMocks.toast.error).toHaveBeenCalledTimes(2))

        // binding modelId 不覆盖功能点所需能力全集：后端保留 id（cody.chat 需 chat，backend:embedding 只有 embedding）。
        const wrongCapBackend = buildExport({ localPool: [], capDefaults: {}, bindings: { 'cody.chat': { modelId: 'backend:embedding', params: {} } } })
        importFile(JSON.stringify(wrongCapBackend))
        await waitFor(() => expect(toastMocks.toast.error).toHaveBeenCalledTimes(3))

        // 本地池条目能力不满足功能点要求（draw.vision 需 vision，条目只有 chat）。
        const wrongCapLocal = buildExport({
            localPool: [{ id: 'local:c', provider: 'p', model: 'm', caps: ['chat'], origin: 'local' }],
            capDefaults: {},
            bindings: { 'draw.vision': { modelId: 'local:c', params: {} } },
        })
        importFile(JSON.stringify(wrongCapLocal))
        await waitFor(() => expect(toastMocks.toast.error).toHaveBeenCalledTimes(4))

        expect(screen.queryByTestId('models-import-preview')).toBeNull()
        expect([POOL_KEY, DEFAULTS_KEY, BINDING_KEY].map((key) => localStorage.getItem(key))).toEqual(before)
    })

    it('parseImport rejects bindings whose model does not cover the function point capability set', () => {
        // 后端保留 id：cody.chat 需要 ['chat']，backend:embedding 只有 ['embedding']。
        expect(
            parseImport(
                JSON.stringify({
                    schema: 'cs-models-blueprint',
                    version: 1,
                    exportedAt: '2026-07-21T00:00:00.000Z',
                    localPool: [],
                    capDefaults: {},
                    bindings: { 'cody.chat': { modelId: 'backend:embedding', params: {} } },
                }),
            ),
        ).toEqual({ ok: false, reason: 'values' })

        // 本地池条目能力不足：draw.agent 需要 chat + tool-use，条目只有 chat。
        expect(
            parseImport(
                JSON.stringify(
                    buildExport({
                        localPool: [{ id: 'local:c', provider: 'p', model: 'm', caps: ['chat'], origin: 'local' }],
                        capDefaults: {},
                        bindings: { 'draw.agent': { modelId: 'local:c', params: {} } },
                    }),
                ),
            ),
        ).toEqual({ ok: false, reason: 'values' })

        // 能力全集满足时仍接受（backend:generation 覆盖 chat + tool-use）。
        const okResult = parseImport(
            JSON.stringify(buildExport({ localPool: [], capDefaults: {}, bindings: { 'draw.agent': { modelId: 'backend:generation', params: {} } } })),
        )
        expect(okResult).toMatchObject({ ok: true })
    })

    it('previews the diff before applying, then atomically overwrites all three stores on confirm', async () => {
        await renderLoaded({
            localPool: [{ id: 'local:a', provider: 'deepseek', model: 'deepseek-chat', caps: ['chat'], origin: 'local' }],
        })

        const incoming: ModelsSnapshot = {
            localPool: [{ id: 'local:b', provider: 'qwen', model: 'qwen-vl', caps: ['vision'], origin: 'local' }],
            capDefaults: { vision: 'local:b' },
            bindings: { 'draw.vision': { modelId: 'local:b', params: {} } },
        }
        importFile(JSON.stringify(buildExport(incoming)))

        const preview = await screen.findByTestId('models-import-preview')
        expect(within(preview).getByTestId('import-diff-pool').textContent).toBe('Pool entries: 1 added · 1 removed · 0 overwritten')
        expect(within(preview).getByTestId('import-diff-defaults').textContent).toBe('Capability defaults: 1 added · 0 removed · 0 overwritten')
        expect(within(preview).getByTestId('import-diff-bindings').textContent).toBe('Feature bindings: 1 added · 0 removed · 0 overwritten')
        // 预览阶段不写入。
        expect(readStorage().localPool[0]?.id).toBe('local:a')

        fireEvent.click(within(preview).getByTestId('models-import-apply'))
        expect(readStorage()).toEqual(incoming)
        expect(screen.queryByTestId('models-import-preview')).toBeNull()
        expect(screen.getByTestId('pool-entry-local:b')).not.toBeNull()
        expect(toastMocks.toast.success).toHaveBeenCalledWith('Blueprint imported')
    })

    it('keeps current state when the import preview is cancelled', async () => {
        const current: ModelsSnapshot = {
            localPool: [{ id: 'local:a', provider: 'deepseek', model: 'deepseek-chat', caps: ['chat'], origin: 'local' }],
            capDefaults: {},
            bindings: {},
        }
        await renderLoaded(current)

        importFile(JSON.stringify(buildExport({ localPool: [], capDefaults: {}, bindings: {} })))
        const preview = await screen.findByTestId('models-import-preview')
        fireEvent.click(within(preview).getByTestId('models-import-cancel'))

        expect(screen.queryByTestId('models-import-preview')).toBeNull()
        expect(readStorage()).toEqual(current)
        expect(toastMocks.toast.success).not.toHaveBeenCalled()
    })

    it('never leaks raw i18n keys into the rendered page', async () => {
        await renderLoaded()
        expect(document.body.textContent).not.toContain('tack.models.')
        // 插值生效：不留 {var} 模板残片。
        expect(document.body.textContent).not.toMatch(/\{(pool|defaults|bindings|count|cap|name|label|added|removed|changed)\}/)
    })

    it('removeEntryEverywhere keeps param-only bindings and drops fully empty ones', () => {
        const snapshot: ModelsSnapshot = {
            localPool: [{ id: 'local:a', provider: 'p', model: 'm', caps: ['chat'], origin: 'local' }],
            capDefaults: { chat: 'local:a', embedding: 'backend:embedding' },
            bindings: {
                'cody.chat': { modelId: 'local:a', params: { temperature: '0.5' } },
                'graph.explain': { modelId: 'local:a', params: {} },
            },
        }
        expect(removeEntryEverywhere(snapshot, 'local:a')).toEqual({
            localPool: [],
            capDefaults: { embedding: 'backend:embedding' },
            bindings: { 'cody.chat': { params: { temperature: '0.5' } } },
        })
    })

    it('parseImport accepts a serialized export round-trip', () => {
        const snapshot: ModelsSnapshot = {
            localPool: [{ id: 'local:a', provider: 'p', model: 'm', caps: ['chat'], origin: 'local' }],
            capDefaults: { chat: 'local:a' },
            bindings: { 'cody.chat': { modelId: 'local:a', params: { temperature: '0.5' } } },
        }
        const result = parseImport(JSON.stringify(buildExport(snapshot)))
        expect(result).toEqual({ ok: true, snapshot })
    })
})
