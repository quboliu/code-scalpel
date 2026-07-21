'use client'

// 「模型」页（原 LLM Config 更名重构，task 202607050155 追加轮；T6-E 精修轮）。
// 两类界限分明的配置：A 模型池（条目 + 能力标签 + 按能力设默认——多模态模型
// 一条多标签，不搞四分类硬隔间）；B 功能点绑定（19 个真实 LLM 调用点逐个
// 配模型 + 附属参数，下拉只列具备所需能力的条目）。
// 诚实边界：generation/embedding 两条来自后端真实配置（只读展示，编辑走高级页，
// loading/error 独立分区）；新增条目/能力默认/功能绑定暂存 localStorage 三 key
// （cs-model-pool / cs-cap-defaults / cs-fn-bindings），云端持久化属 B12 后端后续。
import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Cpu, Download, Info, Plus, Star, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { ErrorState } from '@/components/hf/ErrorState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Pill } from '@/components/tack/Pill'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

import {
    CAPABILITIES,
    FUNCTION_POINTS,
    PARAM_DEFS,
    diffSnapshots,
    parseImport,
    removeEntryEverywhere,
    saveBindings,
    saveCapDefaults,
    saveLocalPool,
    saveSnapshot,
    serializeExport,
    loadBindings,
    loadCapDefaults,
    loadLocalPool,
    type CapabilityKey,
    type FnBinding,
    type ModelsSnapshot,
    type PoolEntry,
} from './lib/registry'

function capLabel(key: CapabilityKey, zh: boolean): string {
    const def = CAPABILITIES.find((cap) => cap.key === key)
    return def ? (zh ? def.zh : def.en) : key
}

function capChip(key: CapabilityKey): string {
    return CAPABILITIES.find((cap) => cap.key === key)?.chip ?? 'border-gray-200 bg-gray-50 text-gray-600'
}

export default function ModelsPage() {
    const { t, locale } = useI18n()
    // 能力/模块/功能点名称来自 registry 领域表（zh/en），页面 chrome 文案走 tack.models.*。
    const zh = locale === 'zh'

    const configQuery = useQuery({ queryKey: ['tack-config'], queryFn: () => api.agent.getConfig() })
    const config = configQuery.data

    const [localPool, setLocalPool] = useState<PoolEntry[]>(() => (typeof window === 'undefined' ? [] : loadLocalPool()))
    const [bindings, setBindings] = useState<Record<string, FnBinding>>(() => (typeof window === 'undefined' ? {} : loadBindings()))
    const [capDefaults, setCapDefaults] = useState<Partial<Record<CapabilityKey, string>>>(() => (typeof window === 'undefined' ? {} : loadCapDefaults()))
    const [capFilter, setCapFilter] = useState<CapabilityKey | null>(null)
    const [moduleFilter, setModuleFilter] = useState<string | null>(null)
    const [adding, setAdding] = useState(false)
    const [draft, setDraft] = useState<{ provider: string; model: string; baseUrl: string; caps: CapabilityKey[] }>({ provider: '', model: '', baseUrl: '', caps: ['chat'] })
    const [importPreview, setImportPreview] = useState<ModelsSnapshot | null>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)

    // 后端真实两条（generation/embedding）；本地暂存条目单列一节。
    const backendPool = useMemo<PoolEntry[]>(() => {
        const entries: PoolEntry[] = []
        if (config?.generation?.configured) {
            entries.push({
                id: 'backend:generation',
                provider: config.generation.provider,
                model: config.generation.model,
                baseUrl: config.generation.base_url,
                apiKeyMasked: config.generation.api_key_masked,
                caps: ['chat', 'tool-use', 'structured'],
                origin: 'backend',
            })
        }
        if (config?.embedding?.configured) {
            entries.push({
                id: 'backend:embedding',
                provider: config.embedding.provider,
                model: config.embedding.model,
                baseUrl: config.embedding.base_url,
                apiKeyMasked: config.embedding.api_key_masked,
                caps: ['embedding'],
                origin: 'backend',
            })
        }
        return entries
    }, [config])
    const pool = useMemo<PoolEntry[]>(() => [...backendPool, ...localPool], [backendPool, localPool])

    const matchesFilter = (entry: PoolEntry) => !capFilter || entry.caps.includes(capFilter)
    const filteredBackend = backendPool.filter(matchesFilter)
    const filteredLocal = localPool.filter(matchesFilter)
    const filteredPool = [...filteredBackend, ...filteredLocal]

    const capCounts = useMemo(() => {
        const counts = new Map<CapabilityKey, number>()
        for (const entry of pool) for (const cap of entry.caps) counts.set(cap, (counts.get(cap) ?? 0) + 1)
        return counts
    }, [pool])

    // 隐式默认显式化：无显式默认时 chat → backend:generation、embedding → backend:embedding
    // （仅在该后端条目真实存在时生效）；其余能力无隐式默认。
    const effectiveDefaultId = (cap: CapabilityKey): string | undefined => {
        const explicit = capDefaults[cap]
        if (explicit) return explicit
        if (cap === 'chat' && backendPool.some((entry) => entry.id === 'backend:generation')) return 'backend:generation'
        if (cap === 'embedding' && backendPool.some((entry) => entry.id === 'backend:embedding')) return 'backend:embedding'
        return undefined
    }

    const modules = useMemo(() => {
        const seen = new Map<string, { zh: string; en: string; badge: string; dot: string; count: number }>()
        for (const fn of FUNCTION_POINTS) {
            const entry = seen.get(fn.module.en) ?? { ...fn.module, count: 0 }
            entry.count += 1
            seen.set(fn.module.en, entry)
        }
        return Array.from(seen.values())
    }, [])
    const visibleFns = moduleFilter ? FUNCTION_POINTS.filter((fn) => fn.module.en === moduleFilter) : FUNCTION_POINTS

    // 三 key 一致性红线：凡是会跨 pool/defaults/bindings 的写入（删除、undo、导入），
    // 一律整体 applySnapshot（state + localStorage 同一份快照）。
    const applySnapshot = (snapshot: ModelsSnapshot) => {
        setLocalPool(snapshot.localPool)
        setCapDefaults(snapshot.capDefaults)
        setBindings(snapshot.bindings)
        saveSnapshot(snapshot)
    }

    const addEntry = () => {
        if (!draft.provider.trim() || !draft.model.trim() || draft.caps.length === 0) return
        const entry: PoolEntry = {
            id: `local:${Date.now().toString(36)}`,
            provider: draft.provider.trim(),
            model: draft.model.trim(),
            baseUrl: draft.baseUrl.trim() || undefined,
            caps: draft.caps,
            origin: 'local',
        }
        const next = [...localPool, entry]
        setLocalPool(next)
        saveLocalPool(next)
        setAdding(false)
        setDraft({ provider: '', model: '', baseUrl: '', caps: ['chat'] })
    }
    const removeEntry = (id: string) => {
        const entry = localPool.find((item) => item.id === id)
        if (!entry) return
        const before: ModelsSnapshot = { localPool, capDefaults, bindings }
        applySnapshot(removeEntryEverywhere(before, id))
        toast(t('tack.models.toastEntryRemoved', { name: `${entry.provider}/${entry.model}` }), {
            duration: 8000,
            action: { label: t('tack.models.toastUndo'), onClick: () => applySnapshot(before) },
        })
    }
    const setDefault = (cap: CapabilityKey, id: string) => {
        const next = { ...capDefaults, [cap]: id }
        setCapDefaults(next)
        saveCapDefaults(next)
    }
    const updateBinding = (key: string, patch: Partial<FnBinding>) => {
        const previous = bindings[key] ?? { params: {} }
        const next = {
            ...bindings,
            [key]: {
                ...previous,
                ...patch,
                params: { ...previous.params, ...(patch.params ?? {}) },
            },
        }
        setBindings(next)
        saveBindings(next)
    }

    const onExport = () => {
        const json = serializeExport({ localPool, capDefaults, bindings })
        const blob = new Blob([json], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = `cs-models-blueprint-v1-${new Date().toISOString().slice(0, 10)}.json`
        anchor.click()
        URL.revokeObjectURL(url)
        toast.success(t('tack.models.toastExported'))
    }
    const onImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        const result = parseImport(await file.text())
        if (!result.ok) {
            // 畸形 JSON / schema / 值：整体拒绝，localStorage 不动。
            toast.error(t('tack.models.importInvalid'))
            return
        }
        setImportPreview(result.snapshot)
    }
    const confirmImport = () => {
        if (!importPreview) return
        applySnapshot(importPreview)
        setImportPreview(null)
        toast.success(t('tack.models.toastImported'))
    }

    const importDiff = importPreview ? diffSnapshots({ localPool, capDefaults, bindings }, importPreview) : null
    const importDiffEmpty = importDiff
        ? [importDiff.pool, importDiff.defaults, importDiff.bindings].every((diff) => diff.added === 0 && diff.removed === 0 && diff.changed === 0)
        : false

    const providerDot = (entry: PoolEntry) => {
        const providerInfo = config?.providers?.find((info) => info.name === entry.provider)
        if (!providerInfo) return <span className="h-2 w-2 shrink-0 rounded-full bg-gray-200" title={t('tack.models.availabilityUnknown')} />
        return (
            <span
                className={providerInfo.available ? 'h-2 w-2 shrink-0 rounded-full bg-emerald-500' : 'h-2 w-2 shrink-0 rounded-full bg-red-400'}
                title={providerInfo.available ? t('tack.models.providerAvailable') : t('tack.models.providerUnavailable')}
            />
        )
    }

    const renderEntry = (entry: PoolEntry) => (
        <div key={entry.id} className="rounded-xl border border-gray-300/80 bg-white px-3 py-2.5" data-testid={`pool-entry-${entry.id}`}>
            <div className="flex items-center gap-2">
                {providerDot(entry)}
                <span className="truncate font-mono text-sm text-gray-950">{entry.provider} / {entry.model}</span>
                <span className={cn('rounded-full px-1.5 py-0.5 text-[10px]', entry.origin === 'backend' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700')}>
                    {entry.origin === 'backend' ? t('tack.models.originBackend') : t('tack.models.originLocal')}
                </span>
                {entry.origin === 'local' ? (
                    <button
                        type="button"
                        className="ml-auto text-gray-300 hover:text-red-600"
                        onClick={() => removeEntry(entry.id)}
                        title={t('tack.models.removeEntryTitle')}
                        aria-label={t('tack.models.removeEntryTitle')}
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                ) : null}
            </div>
            {entry.baseUrl ? <p className="mt-0.5 truncate text-[11px] text-gray-400">{entry.baseUrl}</p> : null}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {entry.caps.map((cap) => {
                    const isDefault = effectiveDefaultId(cap) === entry.id
                    return (
                        <button
                            key={`${entry.id}-${cap}`}
                            type="button"
                            onClick={() => setDefault(cap, entry.id)}
                            title={t('tack.models.setDefaultTitle', { cap: capLabel(cap, zh) })}
                            aria-pressed={isDefault}
                            className={cn(
                                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-shadow',
                                capChip(cap),
                                isDefault ? 'font-semibold shadow-[inset_0_0_0_1px_currentColor]' : 'opacity-80 hover:opacity-100',
                            )}
                        >
                            {capLabel(cap, zh)}
                            {isDefault ? <Star className="h-3 w-3 fill-current" /> : null}
                        </button>
                    )
                })}
            </div>
        </div>
    )

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.models.title')}
                description={t('tack.models.pageDescription')}
                action={
                    <Link href="/tack/llm" className="flex items-center gap-1 text-[11px] text-gray-400 hover:text-gray-700">
                        {t('tack.models.advancedLink')} <ArrowUpRight className="h-3 w-3" />
                    </Link>
                }
            />

            <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2 text-[11px] leading-5 text-blue-800" data-testid="models-blueprint-note">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div className="min-w-0 flex-1 space-y-1">
                    <p>{t('tack.models.blueprintBackend')}</p>
                    <p>{t('tack.models.blueprintLocal')}</p>
                    <p>{t('tack.models.blueprintCloud')}</p>
                    <p className="font-medium" data-testid="models-staged-counts">
                        {t('tack.models.stagedCounts', { pool: localPool.length, defaults: Object.keys(capDefaults).length, bindings: Object.keys(bindings).length })}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button type="button" size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" onClick={onExport} data-testid="models-export-btn">
                            <Download className="h-3.5 w-3.5" /> {t('tack.models.exportBlueprint')}
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" onClick={() => fileInputRef.current?.click()} data-testid="models-import-btn">
                            <Upload className="h-3.5 w-3.5" /> {t('tack.models.importBlueprint')}
                        </Button>
                        <input ref={fileInputRef} type="file" accept="application/json,.json" className="hidden" data-testid="models-import-input" onChange={onImportFile} />
                    </div>
                </div>
            </div>

            {importPreview && importDiff ? (
                <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3" data-testid="models-import-preview">
                    <p className="text-xs font-semibold text-amber-900">{t('tack.models.importPreviewTitle')}</p>
                    {importDiffEmpty ? <p className="text-[11px] text-amber-800">{t('tack.models.importPreviewEmpty')}</p> : null}
                    <ul className="space-y-0.5 text-[11px] text-amber-900">
                        {([
                            ['pool', t('tack.models.catPool'), importDiff.pool],
                            ['defaults', t('tack.models.catDefaults'), importDiff.defaults],
                            ['bindings', t('tack.models.catBindings'), importDiff.bindings],
                        ] as const).map(([key, label, diff]) => (
                            <li key={key} data-testid={`import-diff-${key}`}>
                                {t('tack.models.importPreviewLine', { label, added: diff.added, removed: diff.removed, changed: diff.changed })}
                            </li>
                        ))}
                    </ul>
                    <div className="flex flex-wrap gap-2 pt-1">
                        <Button type="button" size="sm" className="h-7 px-3 text-xs" onClick={confirmImport} data-testid="models-import-apply">
                            {t('tack.models.importApply')}
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="h-7 px-3 text-xs" onClick={() => setImportPreview(null)} data-testid="models-import-cancel">
                            {t('tack.models.importCancel')}
                        </Button>
                    </div>
                </div>
            ) : null}

            <main className="lg:grid lg:grid-cols-[230px_minmax(0,1fr)] lg:items-start lg:gap-6">
                {/* 纵向筛选栏（HF 范式） */}
                <aside className="mb-4 space-y-4 lg:sticky lg:top-6 lg:mb-0 lg:self-start">
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{t('tack.models.poolFilterTitle')}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {CAPABILITIES.map((cap) => (
                                <Pill key={cap.key} active={capFilter === cap.key} count={capCounts.get(cap.key) ?? 0} dot={cap.dot} onClick={() => setCapFilter(capFilter === cap.key ? null : cap.key)}>
                                    {zh ? cap.zh : cap.en}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{t('tack.models.fnFilterTitle')}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {modules.map((module) => (
                                <Pill key={module.en} active={moduleFilter === module.en} count={module.count} dot={module.dot} onClick={() => setModuleFilter(moduleFilter === module.en ? null : module.en)}>
                                    {zh ? module.zh : module.en}
                                </Pill>
                            ))}
                        </div>
                    </div>
                </aside>

                <div className="min-w-0 space-y-6">
                    {/* A · 模型池 */}
                    <section data-testid="models-pool">
                        <header className="mb-2 flex items-center justify-between">
                            <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-950">
                                <Cpu className="h-4 w-4 text-gray-400" /> {t('tack.models.poolTitle')}
                                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600">{filteredPool.length}</span>
                            </h2>
                            <Button type="button" size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" onClick={() => setAdding(!adding)} data-testid="models-add-btn">
                                <Plus className="h-3.5 w-3.5" /> {t('tack.models.addEntry')}
                            </Button>
                        </header>
                        <p className="mb-3 text-[11px] leading-5 text-gray-500">{t('tack.models.defaultsNote')}</p>

                        {adding ? (
                            <div className="mb-3 space-y-2 rounded-xl border border-gray-200 bg-gray-50/60 p-3" data-testid="models-add-form">
                                <div className="grid gap-2 sm:grid-cols-3">
                                    <input value={draft.provider} onChange={(event) => setDraft({ ...draft, provider: event.target.value })} placeholder={t('tack.models.providerPlaceholder')} className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs" />
                                    <input value={draft.model} onChange={(event) => setDraft({ ...draft, model: event.target.value })} placeholder={t('tack.models.modelPlaceholder')} className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs" />
                                    <input value={draft.baseUrl} onChange={(event) => setDraft({ ...draft, baseUrl: event.target.value })} placeholder={t('tack.models.baseUrlPlaceholder')} className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs" />
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[11px] text-gray-500">{t('tack.models.capsLabel')}</span>
                                    {CAPABILITIES.map((cap) => (
                                        <button
                                            key={cap.key}
                                            type="button"
                                            onClick={() => setDraft({ ...draft, caps: draft.caps.includes(cap.key) ? draft.caps.filter((c) => c !== cap.key) : [...draft.caps, cap.key] })}
                                            className={cn('rounded-full border px-2 py-0.5 text-[11px]', draft.caps.includes(cap.key) ? 'border-gray-950 bg-gray-950 text-white' : 'border-gray-200 bg-white text-gray-600')}
                                        >
                                            {zh ? cap.zh : cap.en}
                                        </button>
                                    ))}
                                    <Button type="button" size="sm" className="ml-auto h-7 px-3 text-xs" onClick={addEntry}>{t('tack.models.saveLocal')}</Button>
                                </div>
                            </div>
                        ) : null}

                        {/* 后端真实配置：loading/error 独立分区，失败不拖垮本地蓝图区 */}
                        <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{t('tack.models.backendConfigTitle')}</h3>
                        {configQuery.isPending ? (
                            <div className="mb-4 grid gap-2 sm:grid-cols-2" data-testid="models-backend-loading" aria-label={t('tack.models.configLoadingLabel')}>
                                <CardSkeleton className="h-[92px]" />
                                <CardSkeleton className="h-[92px]" />
                            </div>
                        ) : configQuery.isError ? (
                            <div className="mb-4" data-testid="models-backend-error">
                                <ErrorState
                                    variant="inline"
                                    title={t('tack.models.configErrorTitle')}
                                    description={t('tack.models.configErrorDescription')}
                                    error={configQuery.error}
                                    onRetry={() => configQuery.refetch()}
                                    retryLabel={t('tack.models.retry')}
                                />
                            </div>
                        ) : (
                            <div className="mb-4 space-y-2" data-testid="models-backend-list">
                                {filteredBackend.map(renderEntry)}
                                {filteredBackend.length === 0 ? (
                                    <p className="rounded-xl border border-dashed border-gray-200 py-4 text-center text-xs text-gray-400">{t('tack.models.emptyPool')}</p>
                                ) : null}
                            </div>
                        )}

                        {/* 本地暂存条目：任何后端状态下都可用 */}
                        <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{t('tack.models.localEntriesTitle')}</h3>
                        <div className="space-y-2" data-testid="models-local-list">
                            {filteredLocal.map(renderEntry)}
                            {filteredLocal.length === 0 ? (
                                <p className="rounded-xl border border-dashed border-gray-200 py-4 text-center text-xs text-gray-400">{t('tack.models.emptyLocalPool')}</p>
                            ) : null}
                        </div>
                    </section>

                    {/* B · 功能点绑定 */}
                    <section data-testid="models-bindings">
                        <h2 className="mb-2 text-sm font-semibold text-gray-950">
                            {t('tack.models.bindingsTitle')}
                            <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-normal text-gray-600">{visibleFns.length}</span>
                        </h2>
                        <div className="space-y-5">
                            {modules
                                .filter((module) => !moduleFilter || module.en === moduleFilter)
                                .map((module) => {
                                    const fns = FUNCTION_POINTS.filter((fn) => fn.module.en === module.en)
                                    return (
                                        <div key={module.en} data-testid={`fn-module-${module.en}`}>
                                            <div className="mb-2 flex items-center gap-2">
                                                <span className={cn('inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold', module.badge)}>
                                                    {zh ? module.zh : module.en}
                                                </span>
                                                <span className="text-[11px] text-gray-400">{t('tack.models.featureCount', { count: fns.length })}</span>
                                                <span className="h-px flex-1 bg-gray-100" />
                                            </div>
                                            <div className="space-y-2">
                                                {fns.map((fn) => {
                                                    const candidates = pool.filter((entry) => fn.caps.every((cap) => entry.caps.includes(cap)))
                                                    const binding = bindings[fn.key] ?? { params: {} }
                                                    const fallbackDefault = candidates.find((entry) => fn.caps.some((cap) => effectiveDefaultId(cap) === entry.id))
                                                    const fnName = zh ? fn.zh : fn.en
                                                    return (
                                                        <div key={fn.key} className="rounded-xl border border-gray-300/80 bg-white px-3.5 py-3" data-testid={`fn-${fn.key}`}>
                                                            <div className="flex flex-wrap items-center gap-2.5">
                                                                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border', fn.module.badge)}>
                                                                    <fn.icon className="h-4 w-4" strokeWidth={1.9} />
                                                                </span>
                                                                <span className="min-w-0 flex-1 basis-40 truncate text-sm font-semibold text-gray-950">{fnName}</span>
                                                                {fn.caps.map((cap) => (
                                                                    <span key={`${fn.key}-${cap}`} className={cn('rounded-full border px-2 py-0.5 text-[11px] font-medium', capChip(cap))}>{capLabel(cap, zh)}</span>
                                                                ))}
                                                                <select
                                                                    value={binding.modelId ?? ''}
                                                                    onChange={(event) => updateBinding(fn.key, { modelId: event.target.value || undefined })}
                                                                    aria-label={fnName}
                                                                    className="cs-select h-8 w-full min-w-0 rounded-lg pl-2 font-mono text-xs font-medium text-gray-900 sm:w-auto sm:max-w-[260px]"
                                                                >
                                                                    <option value="">
                                                                        {fallbackDefault
                                                                            ? t('tack.models.followsDefault', { name: `${fallbackDefault.provider}/${fallbackDefault.model}` })
                                                                            : t('tack.models.unboundNoDefault')}
                                                                    </option>
                                                                    {candidates.map((entry) => (
                                                                        <option key={entry.id} value={entry.id}>{entry.provider} / {entry.model}</option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                                                                {fn.params.map((param) => (
                                                                    <label key={param} className="flex items-center gap-1.5 text-xs font-medium text-gray-700">
                                                                        {zh ? PARAM_DEFS[param].zh : PARAM_DEFS[param].en}
                                                                        <input
                                                                            value={binding.params[param] ?? ''}
                                                                            onChange={(event) => updateBinding(fn.key, { params: { [param]: event.target.value } })}
                                                                            placeholder={PARAM_DEFS[param].placeholder}
                                                                            className="h-7 w-20 rounded-md border border-gray-300 bg-white px-2 text-xs text-gray-900 shadow-sm placeholder:text-gray-300"
                                                                        />
                                                                    </label>
                                                                ))}
                                                                <span className="ml-auto rounded bg-gray-50 px-1.5 py-0.5 font-mono text-[10px] text-gray-400" title={fn.source}>{fn.key}</span>
                                                            </div>
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    )
                                })}
                        </div>
                    </section>
                </div>
            </main>
        </div>
    )
}
