'use client'

// 「模型」页（原 LLM Config 更名重构，task 202607050155 追加轮）。
// 两类界限分明的配置：A 模型池（条目 + 能力标签 + 按能力设默认——多模态模型
// 一条多标签，不搞四分类硬隔间）；B 功能点绑定（19 个真实 LLM 调用点逐个
// 配模型 + 附属参数，下拉只列具备所需能力的条目）。
// 本轮为配置蓝图：generation/embedding 两条来自后端真实配置（只读展示，编辑走
// 高级页）；新增条目/绑定/默认值暂存 localStorage，后端接入登记 backend-requests。
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Cpu, Info, Plus, Star, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/hf/PageHeader'
import { Pill } from '@/components/tack/Pill'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

import {
    CAPABILITIES,
    FUNCTION_POINTS,
    PARAM_DEFS,
    loadBindings,
    loadCapDefaults,
    loadLocalPool,
    saveBindings,
    saveCapDefaults,
    saveLocalPool,
    type CapabilityKey,
    type FnBinding,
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
    const { locale } = useI18n()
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

    // 模型池 = 后端真实两条（generation/embedding）+ 本地暂存条目。
    const pool = useMemo<PoolEntry[]>(() => {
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
        return [...entries, ...localPool]
    }, [config, localPool])

    const filteredPool = capFilter ? pool.filter((entry) => entry.caps.includes(capFilter)) : pool
    const capCounts = useMemo(() => {
        const counts = new Map<CapabilityKey, number>()
        for (const entry of pool) for (const cap of entry.caps) counts.set(cap, (counts.get(cap) ?? 0) + 1)
        return counts
    }, [pool])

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
        const next = localPool.filter((entry) => entry.id !== id)
        setLocalPool(next)
        saveLocalPool(next)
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

    return (
        <div className="space-y-5">
            <PageHeader
                title={zh ? '模型' : 'Models'}
                description={zh ? '模型池（能力标签 + 按能力设默认）与逐功能点的模型绑定。' : 'Model pool with capability tags & per-capability defaults, plus per-feature bindings.'}
                action={
                    <Link href="/tack/llm" className="flex items-center gap-1 text-[11px] text-gray-400 hover:text-gray-700">
                        {zh ? '高级配置（生成/Embedding 表单、Flags）' : 'Advanced (generation/embedding forms, flags)'} <ArrowUpRight className="h-3 w-3" />
                    </Link>
                }
            />

            <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2 text-[11px] leading-5 text-blue-800" data-testid="models-blueprint-note">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                    {zh
                        ? '本页为配置蓝图：generation / Embedding 两条来自后端真实配置；新增条目、能力默认值与功能点绑定暂存在本地，后端落库接入在下一轮（已登记 docs/backend-requests）。'
                        : 'Blueprint mode: the generation/embedding entries reflect live backend config; new entries, capability defaults and per-feature bindings are stored locally until backend persistence lands (tracked in docs/backend-requests).'}
                </span>
            </div>

            <main className="lg:grid lg:grid-cols-[230px_minmax(0,1fr)] lg:items-start lg:gap-6">
                {/* 纵向筛选栏（HF 范式） */}
                <aside className="mb-4 space-y-4 lg:sticky lg:top-6 lg:mb-0 lg:self-start">
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{zh ? '按能力筛模型池' : 'Pool by capability'}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {CAPABILITIES.map((cap) => (
                                <Pill key={cap.key} active={capFilter === cap.key} count={capCounts.get(cap.key) ?? 0} dot={cap.dot} onClick={() => setCapFilter(capFilter === cap.key ? null : cap.key)}>
                                    {zh ? cap.zh : cap.en}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{zh ? '按模块筛功能点' : 'Features by module'}</p>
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
                                <Cpu className="h-4 w-4 text-gray-400" /> {zh ? '模型池' : 'Model pool'}
                                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600">{filteredPool.length}</span>
                            </h2>
                            <Button type="button" size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" onClick={() => setAdding(!adding)} data-testid="models-add-btn">
                                <Plus className="h-3.5 w-3.5" /> {zh ? '添加条目' : 'Add entry'}
                            </Button>
                        </header>

                        {adding ? (
                            <div className="mb-3 space-y-2 rounded-xl border border-gray-200 bg-gray-50/60 p-3" data-testid="models-add-form">
                                <div className="grid gap-2 sm:grid-cols-3">
                                    <input value={draft.provider} onChange={(event) => setDraft({ ...draft, provider: event.target.value })} placeholder="provider（如 openai / deepseek）" className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs" />
                                    <input value={draft.model} onChange={(event) => setDraft({ ...draft, model: event.target.value })} placeholder="model（如 gpt-4o）" className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs" />
                                    <input value={draft.baseUrl} onChange={(event) => setDraft({ ...draft, baseUrl: event.target.value })} placeholder="base_url（可选）" className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs" />
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[11px] text-gray-500">{zh ? '能力：' : 'Capabilities:'}</span>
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
                                    <Button type="button" size="sm" className="ml-auto h-7 px-3 text-xs" onClick={addEntry}>{zh ? '保存（本地）' : 'Save (local)'}</Button>
                                </div>
                            </div>
                        ) : null}

                        <div className="space-y-2">
                            {filteredPool.map((entry) => (
                                <div key={entry.id} className="rounded-xl border border-gray-300/80 bg-white px-3 py-2.5" data-testid={`pool-entry-${entry.id}`}>
                                    <div className="flex items-center gap-2">
                                        {(() => {
                                            const providerInfo = config?.providers?.find((info) => info.name === entry.provider)
                                            return providerInfo ? (
                                                <span
                                                    className={providerInfo.available ? 'h-2 w-2 shrink-0 rounded-full bg-emerald-500' : 'h-2 w-2 shrink-0 rounded-full bg-red-400'}
                                                    title={providerInfo.available ? (zh ? 'provider 可用' : 'provider available') : (zh ? 'provider 不可用' : 'provider unavailable')}
                                                />
                                            ) : (
                                                <span className="h-2 w-2 shrink-0 rounded-full bg-gray-200" title={zh ? '未知可用性' : 'availability unknown'} />
                                            )
                                        })()}
                                        <span className="truncate font-mono text-sm text-gray-950">{entry.provider} / {entry.model}</span>
                                        <span className={cn('rounded-full px-1.5 py-0.5 text-[10px]', entry.origin === 'backend' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700')}>
                                            {entry.origin === 'backend' ? (zh ? '后端已存' : 'backend') : (zh ? '本地暂存 · 待后端' : 'local · pending backend')}
                                        </span>
                                        {entry.origin === 'local' ? (
                                            <button type="button" className="ml-auto text-gray-300 hover:text-red-600" onClick={() => removeEntry(entry.id)} title={zh ? '删除' : 'Remove'}>
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        ) : null}
                                    </div>
                                    {entry.baseUrl ? <p className="mt-0.5 truncate text-[11px] text-gray-400">{entry.baseUrl}</p> : null}
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                        {entry.caps.map((cap) => {
                                            const isDefault = (capDefaults[cap] ?? (cap === 'chat' && entry.id === 'backend:generation' ? entry.id : cap === 'embedding' && entry.id === 'backend:embedding' ? entry.id : undefined)) === entry.id
                                            return (
                                                <button
                                                    key={cap}
                                                    type="button"
                                                    onClick={() => setDefault(cap, entry.id)}
                                                    title={zh ? `设为「${capLabel(cap, zh)}」默认` : `Set as ${capLabel(cap, zh)} default`}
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
                                        <span className="ml-1 text-[10px] text-gray-300">{zh ? '点能力标签 = 设为该能力默认' : 'click a tag to set default'}</span>
                                    </div>
                                </div>
                            ))}
                            {filteredPool.length === 0 ? <p className="rounded-xl border border-dashed border-gray-200 py-6 text-center text-xs text-gray-400">{zh ? '该能力下暂无模型条目' : 'No entries for this capability'}</p> : null}
                        </div>
                    </section>

                    {/* B · 功能点绑定 */}
                    <section data-testid="models-bindings">
                        <h2 className="mb-2 text-sm font-semibold text-gray-950">
                            {zh ? '功能点模型绑定' : 'Per-feature bindings'}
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
                                                <span className="text-[11px] text-gray-400">{fns.length} {zh ? '个功能点' : 'features'}</span>
                                                <span className="h-px flex-1 bg-gray-100" />
                                            </div>
                                            <div className="space-y-2">
                                                {fns.map((fn) => {
                                                    const candidates = pool.filter((entry) => fn.caps.every((cap) => entry.caps.includes(cap)))
                                                    const binding = bindings[fn.key] ?? { params: {} }
                                                    const fallbackDefault = candidates.find((entry) => fn.caps.some((cap) => capDefaults[cap] === entry.id))
                                                    return (
                                                        <div key={fn.key} className="rounded-xl border border-gray-300/80 bg-white px-3.5 py-3" data-testid={`fn-${fn.key}`}>
                                                            <div className="flex flex-wrap items-center gap-2.5">
                                                                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border', fn.module.badge)}>
                                                                    <fn.icon className="h-4 w-4" strokeWidth={1.9} />
                                                                </span>
                                                                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-950">{zh ? fn.zh : fn.en}</span>
                                                                {fn.caps.map((cap) => (
                                                                    <span key={cap} className={cn('rounded-full border px-2 py-0.5 text-[11px] font-medium', capChip(cap))}>{capLabel(cap, zh)}</span>
                                                                ))}
                                                                <select
                                                                    value={binding.modelId ?? ''}
                                                                    onChange={(event) => updateBinding(fn.key, { modelId: event.target.value || undefined })}
                                                                    className="h-8 max-w-[260px] rounded-lg border border-gray-300 bg-white px-2 font-mono text-xs font-medium text-gray-900 shadow-sm"
                                                                >
                                                                    <option value="">{fallbackDefault ? `${zh ? '默认' : 'default'} · ${fallbackDefault.provider}/${fallbackDefault.model}` : (zh ? '未绑定（跟随默认）' : 'unbound (follow default)')}</option>
                                                                    {candidates.map((entry) => (
                                                                        <option key={entry.id} value={entry.id}>{entry.provider} / {entry.model}</option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                                                                {fn.params.map((param) => (
                                                                    <label key={param} className="flex items-center gap-1.5 text-[11px] font-medium text-gray-600">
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
