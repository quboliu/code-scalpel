'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'

import { ParadigmGlyph } from './ParadigmGlyph'
import { ParadigmKindBadge } from './ParadigmKindBadge'
import { ParadigmOriginBadge } from './ParadigmOriginBadge'
import { isConflictLine, serializeFusionCreate } from './canvas-model'
import { EmptyState } from '@/components/hf/EmptyState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { api, type FusionParadigmDraft, type Paradigm, type ParadigmDraftAssetReference } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import type { FusionSourceError } from '@/modules/paradigms/fusion-navigation'

export type { FusionSourceError } from '@/modules/paradigms/fusion-navigation'

export function ConflictAnnotations({ markdown }: { markdown: string }) {
    const conflicts = markdown.split('\n').filter(isConflictLine)
    if (conflicts.length === 0) return null
    return (
        <div className="space-y-2" data-testid="fusion-conflicts" role="note">
            {conflicts.map((line, index) => (
                <p key={`${line}-${index}`} className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                    <span className="mr-1 font-semibold">⚠</span>{line.replace(/^\s*(?:[-*>]\s*)?⚠?\s*/, '')}
                </p>
            ))}
        </div>
    )
}

/** 部分失败源范式列表：保留原 id 与安全错误文本（纯 React 文本渲染，自动转义）。 */
function SourceErrorList({ errors }: { errors: FusionSourceError[] }) {
    const { t } = useI18n()
    if (errors.length === 0) return null
    return (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 dark:border-red-900/60 dark:bg-red-950/40">
            <p className="text-sm font-semibold text-red-900 dark:text-red-200">
                {t('paradigms.fusion.sourceErrorsTitle', { count: errors.length })}
            </p>
            <ul className="mt-1.5 space-y-1 text-xs leading-5 text-red-800 dark:text-red-300">
                {errors.map((error) => (
                    <li key={error.id} className="break-all">
                        <span className="font-mono">{error.id}</span>
                        <span> — {error.message || t('paradigms.fusion.sourceLoadFailed')}</span>
                    </li>
                ))}
            </ul>
        </div>
    )
}

/** 源范式卡：origin/title/summary 之外补 target kind 徽章、updated 时间与 id 短码。 */
function SourceParadigmCard({ paradigm, locale }: { paradigm: Paradigm; locale: string }) {
    const updatedAt = new Date(paradigm.updated_at)
    const updatedLabel = Number.isNaN(updatedAt.getTime())
        ? paradigm.updated_at
        : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(updatedAt)
    return (
        <article className="rounded-xl bg-white p-3 shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 dark:bg-gray-950 dark:ring-gray-700">
            <div className="flex flex-wrap items-center gap-1.5">
                <ParadigmOriginBadge origin={paradigm.origin} />
                <ParadigmKindBadge kind={paradigm.target_kind} />
            </div>
            <h3 className="mt-2 text-sm font-semibold">{paradigm.title}</h3>
            <p className="mt-1 line-clamp-3 text-xs leading-5 text-gray-500">{paradigm.summary}</p>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-gray-400">
                <time dateTime={paradigm.updated_at}>{updatedLabel}</time>
                <span aria-hidden>·</span>
                <span className="font-mono">{paradigm.id.slice(0, 8)}…</span>
            </p>
        </article>
    )
}

export function FusionParadigmCanvas({
    paradigms,
    backHref = '/paradigms',
    handoffFailed = false,
    sourceErrors = [],
}: {
    paradigms: Paradigm[]
    /** 已由调用方 safeRedirect 归一化的安全返回路径。 */
    backHref?: string
    /** selection_key 交接失效：空态切换为「圈选已失效」文案。 */
    handoffFailed?: boolean
    /** 批量拉取中的失败项（保留原 id + 安全错误文本）。 */
    sourceErrors?: FusionSourceError[]
}) {
    const { locale, t } = useI18n()
    const router = useRouter()
    const inheritedId = `fusion-inheritance-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`
    const [draft, setDraft] = useState<FusionParadigmDraft | null>(null)
    const [inherited, setInherited] = useState<ParadigmDraftAssetReference[]>([])
    const [drafting, setDrafting] = useState(paradigms.length >= 2)
    const [saving, setSaving] = useState(false)
    const abortRef = useRef<AbortController | null>(null)
    const requestSeq = useRef(0)
    // t 经 ref 取用：部分测试替身每次渲染返回新函数，直接入 deps 会让起草效应反复重启。
    const tRef = useRef(t)
    tRef.current = t

    const startDraft = useCallback(() => {
        if (paradigms.length < 2) return
        abortRef.current?.abort()
        const controller = new AbortController()
        abortRef.current = controller
        const seq = ++requestSeq.current
        setDrafting(true)
        void api.paradigms.createFusionDraft(
            { paradigm_ids: paradigms.map((paradigm) => paradigm.id) },
            { signal: controller.signal },
        )
            .then((response) => {
                // 已被取消或被更新请求取代：晚返回不得覆盖新结果。
                if (controller.signal.aborted || seq !== requestSeq.current) return
                setDraft(response)
                setInherited(response.inherited_asset_links)
            })
            .catch((error) => {
                // abort / 被取代的请求失败不弹普通失败 toast。
                if (controller.signal.aborted || seq !== requestSeq.current) return
                toast.error(error instanceof Error ? error.message : tRef.current('paradigms.fusion.draftError'))
            })
            .finally(() => {
                // 只有最新一轮负责结束 drafting，旧轮不干预新一轮的进行态。
                if (seq === requestSeq.current) setDrafting(false)
            })
    }, [paradigms])

    useEffect(() => {
        if (paradigms.length >= 2) startDraft()
        return () => abortRef.current?.abort()
    }, [startDraft, paradigms.length])

    const cancelDraft = () => {
        abortRef.current?.abort()
        setDrafting(false)
    }

    const toggleAsset = (asset: ParadigmDraftAssetReference) => {
        setInherited((current) => current.some((item) => item.asset_kind === asset.asset_kind && item.id === asset.id)
            ? current.filter((item) => item.asset_kind !== asset.asset_kind || item.id !== asset.id)
            : [...current, asset])
    }

    const update = <K extends keyof FusionParadigmDraft>(key: K, value: FusionParadigmDraft[K]) => {
        setDraft((current) => current ? { ...current, [key]: value } : current)
    }

    const save = async () => {
        if (!draft || !draft.title.trim()) return
        setSaving(true)
        try {
            const created = await api.paradigms.create(serializeFusionCreate({ draft, paradigms, inheritedAssets: inherited }))
            toast.success(t('paradigms.fusion.saved'))
            router.push(`/paradigms/${created.id}`)
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t('paradigms.fusion.saveError'))
        } finally {
            setSaving(false)
        }
    }

    if (paradigms.length < 2) {
        return (
            <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
                <div className="mx-auto max-w-3xl space-y-4 px-4 py-10">
                    <SourceErrorList errors={sourceErrors} />
                    <EmptyState
                        icon={<ParadigmGlyph className="text-[36px] leading-none" />}
                        title={t('paradigms.fusion.title')}
                        description={handoffFailed ? t('paradigms.fusion.handoffInvalid') : t('paradigms.fusion.selectAtLeastTwo')}
                        action={<Button size="sm" onClick={() => router.push(backHref)}>{t('paradigms.fusion.backToSources')}</Button>}
                    />
                </div>
            </main>
        )
    }

    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950" data-testid="fusion-paradigm-canvas">
            <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
                <header className="flex flex-wrap items-center gap-3 border-b border-gray-100 pb-4 dark:border-gray-800">
                    <div>
                        <p className="text-xs text-gray-400">{t('paradigms.fusion.sourceCount', { count: paradigms.length })}</p>
                        <h1 className="mt-0.5 flex items-baseline gap-2 text-[19px] font-semibold tracking-tight text-gray-950 dark:text-gray-100"><ParadigmGlyph className="text-[17px]" />{t('paradigms.fusion.title')}</h1>
                    </div>
                    <div className="ml-auto flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => router.push(backHref)}>{t('paradigms.actions.cancel')}</Button>
                        <Button size="sm" disabled={!draft || drafting || saving} onClick={() => void save()}>
                            {saving ? <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}{t('paradigms.fusion.confirm')}
                        </Button>
                    </div>
                </header>
                {sourceErrors.length > 0 ? <div className="mt-4"><SourceErrorList errors={sourceErrors} /></div> : null}
                <div className="mt-4 grid min-h-[620px] overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 lg:grid-cols-[300px_minmax(0,1fr)] dark:bg-gray-950 dark:ring-gray-800">
                    <aside className="border-b border-gray-100 bg-gray-50/70 p-4 lg:border-b-0 lg:border-r dark:border-gray-800 dark:bg-gray-900/40">
                        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.fusion.sourceParadigms')}</h2>
                        <div className="mt-3 space-y-2.5">
                            {paradigms.map((paradigm) => <SourceParadigmCard key={paradigm.id} paradigm={paradigm} locale={locale} />)}
                        </div>
                    </aside>
                    <section className="min-w-0 p-4 sm:p-6">
                        <div className="flex items-center gap-2">
                            <ParadigmGlyph className="text-[13px]" />
                            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.fusion.aiDraft')}</h2>
                            {drafting ? <LoaderCircle className="h-3.5 w-3.5 animate-spin text-gray-400" /> : null}
                            <div className="ml-auto">
                                {drafting ? (
                                    <Button variant="ghost" size="sm" onClick={cancelDraft}>{t('paradigms.fusion.cancelDraft')}</Button>
                                ) : (
                                    <Button variant="ghost" size="sm" onClick={startDraft}>{t('paradigms.fusion.redraft')}</Button>
                                )}
                            </div>
                        </div>
                        {draft ? <div className="mt-3 grid gap-3"><Input aria-label={t('paradigms.fields.title')} value={draft.title} onChange={(event) => update('title', event.target.value)} className="font-semibold" /><Textarea aria-label={t('paradigms.fields.summary')} value={draft.summary} onChange={(event) => update('summary', event.target.value)} rows={2} className="resize-y" /><ConflictAnnotations markdown={draft.body_markdown} /><Textarea aria-label={t('paradigms.fields.bodyMarkdown')} value={draft.body_markdown} onChange={(event) => update('body_markdown', event.target.value)} rows={13} className="resize-y font-mono text-xs leading-6" /><Textarea aria-label={t('paradigms.fields.applicability')} value={draft.applicability} onChange={(event) => update('applicability', event.target.value)} rows={2} className="resize-y" /></div> : null}
                        <fieldset className="mt-6"><legend className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.fusion.inheritance')}</legend><div className="mt-2 space-y-2">{(draft?.inherited_asset_links ?? []).map((asset) => { const checked = inherited.some((item) => item.asset_kind === asset.asset_kind && item.id === asset.id); const inputId = `${inheritedId}-${asset.asset_kind}-${asset.id}`; return <label key={inputId} htmlFor={inputId} className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"><input id={inputId} type="checkbox" checked={checked} onChange={() => toggleAsset(asset)} /><span>{t(`paradigms.assetKind.${asset.asset_kind}`)}</span><span className="font-mono text-xs text-gray-400">{asset.id.slice(0, 8)}…</span></label> })}</div></fieldset>
                    </section>
                </div>
            </div>
        </main>
    )
}
