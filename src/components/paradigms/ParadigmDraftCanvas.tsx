'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, LoaderCircle, Sparkles } from 'lucide-react'
import { toast } from 'sonner'

import { EmptyState } from '@/components/hf/EmptyState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { api, type ParadigmDraft } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { ParadigmGlyph } from './ParadigmGlyph'
import { ParadigmKindBadge } from './ParadigmKindBadge'
import { serializeHandmadeCreate, targetKindForAssets, type CanvasAssetReference } from './canvas-model'

function DraftField({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-400">{label}</span>
            {children}
        </div>
    )
}

function emptyDraft(): ParadigmDraft {
    return { title: '', summary: '', body_markdown: '', applicability: '' }
}

export function ParadigmDraftCanvas({
    assets,
    backHref = '/paradigms',
    handoffFailed = false,
}: {
    assets: CanvasAssetReference[]
    /** 返回落点，已由调用方经 safeRedirect 归一化。 */
    backHref?: string
    /** selection_key 通道失效标记：空态改显示「圈选已失效」文案。 */
    handoffFailed?: boolean
}) {
    const { t } = useI18n()
    const router = useRouter()
    const idBase = useId().replace(/[^A-Za-z0-9_-]/g, '')
    const intentId = `paradigm-intent-${idBase}`
    const assetsPanelId = `paradigm-assets-${idBase}`
    const [intent, setIntent] = useState('')
    const [draft, setDraft] = useState<ParadigmDraft>(emptyDraft)
    const [drafting, setDrafting] = useState(assets.length > 0)
    const [saving, setSaving] = useState(false)
    const [assetsOpen, setAssetsOpen] = useState(false)
    const targetKind = targetKindForAssets(assets)
    // 当前在飞请求的 AbortController 与请求序号：序号用于防止晚返回覆盖较新的 draft。
    const abortRef = useRef<AbortController | null>(null)
    const requestSeq = useRef(0)

    const createDraft = async (nextIntent = intent) => {
        // 连续 redraft：先取消上一轮，再开启新一轮。
        abortRef.current?.abort()
        const controller = new AbortController()
        abortRef.current = controller
        const seq = ++requestSeq.current
        setDrafting(true)
        try {
            const result = await api.paradigms.createDraft({
                target_kind: targetKind,
                source_asset_refs: assets.map(({ asset_kind, id }) => ({ asset_kind, id })),
                ...(nextIntent.trim() ? { intent: nextIntent.trim() } : {}),
            }, { signal: controller.signal })
            // 晚返回的旧响应不得覆盖较新的 draft。
            if (seq !== requestSeq.current) return
            setDraft(result)
        } catch (error) {
            // 主动取消或已被更新的请求取代：静默，不弹失败 toast，不动现有 draft。
            if (controller.signal.aborted || seq !== requestSeq.current) return
            toast.error(error instanceof Error ? error.message : t('paradigms.canvas.draftError'))
        } finally {
            if (seq === requestSeq.current) setDrafting(false)
        }
    }

    const cancelDraft = () => {
        abortRef.current?.abort()
        setDrafting(false)
    }

    useEffect(() => {
        if (assets.length > 0) void createDraft('')
        // The first draft reflects the selected sources. Intent-based redrafting is user initiated.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // unmount 时中止仍在飞的草稿请求。
    useEffect(() => () => {
        abortRef.current?.abort()
    }, [])

    const update = <K extends keyof ParadigmDraft>(key: K, value: ParadigmDraft[K]) => {
        setDraft((current) => ({ ...current, [key]: value }))
    }

    const save = async () => {
        if (!draft.title.trim()) {
            toast.error(t('paradigms.canvas.titleRequired'))
            return
        }
        setSaving(true)
        try {
            const created = await api.paradigms.create(serializeHandmadeCreate({ draft, targetKind, assets }))
            toast.success(t('paradigms.canvas.linkedAssets', { count: assets.length }))
            router.push(`/paradigms/${created.id}`)
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t('paradigms.canvas.saveError'))
        } finally {
            setSaving(false)
        }
    }

    // 空 assets：可恢复的引导/错误态，绝不进入起草流程。
    if (assets.length === 0) {
        return (
            <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950" data-testid="paradigm-draft-canvas">
                <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
                    <EmptyState
                        icon={<Sparkles className="h-10 w-10" />}
                        title={t('paradigms.canvas.emptyTitle')}
                        description={handoffFailed ? t('paradigms.canvas.handoffInvalid') : t('paradigms.canvas.emptyDescription')}
                        action={
                            <Button size="sm" className="rounded-full px-4" onClick={() => router.push(backHref)}>
                                {t('paradigms.canvas.backToSources')}
                            </Button>
                        }
                    />
                </div>
            </main>
        )
    }

    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950" data-testid="paradigm-draft-canvas">
            <div className="bg-[radial-gradient(90%_220px_at_18%_0%,rgb(37_99_235/0.055),transparent_70%)] dark:bg-none">
                <div className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
                    <header className="flex flex-wrap items-center gap-3 pb-4">
                        <div>
                            <p className="text-xs text-gray-400">{t('paradigms.canvas.selectedAssets', { count: assets.length })}</p>
                            <h1 className="mt-0.5 flex items-baseline gap-2 text-[19px] font-semibold tracking-tight text-gray-950 dark:text-gray-100">
                                <ParadigmGlyph className="text-[17px]" />
                                {t('paradigms.canvas.handmadeTitle')}
                            </h1>
                        </div>
                        <div className="ml-auto flex gap-2">
                            <Button variant="outline" size="sm" className="h-8 rounded-full px-3.5" onClick={() => router.push(backHref)}>{t('paradigms.actions.cancel')}</Button>
                            <Button size="sm" className="h-8 rounded-full px-3.5" onClick={save} disabled={saving || drafting}>
                                {saving ? <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                                {t('paradigms.canvas.saveAndLink', { count: assets.length })}
                            </Button>
                        </div>
                    </header>
                </div>
            </div>

            <div className="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
                <div className="grid min-h-[620px] overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 lg:grid-cols-[300px_minmax(0,1fr)] dark:bg-gray-950 dark:ring-gray-800">
                    <aside className="border-b border-gray-100 bg-gray-50/70 p-4 lg:border-b-0 lg:border-r dark:border-gray-800 dark:bg-gray-900/40">
                        <button
                            type="button"
                            aria-expanded={assetsOpen}
                            aria-controls={assetsPanelId}
                            onClick={() => setAssetsOpen((open) => !open)}
                            className="flex w-full items-center justify-between text-left lg:hidden"
                        >
                            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.canvas.sourceAssets', { count: assets.length })}</span>
                            <ChevronDown aria-hidden="true" className={cn('h-4 w-4 text-gray-400 transition-transform', assetsOpen && 'rotate-180')} />
                        </button>
                        <h2 className="hidden text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400 lg:block">{t('paradigms.canvas.sourceAssets', { count: assets.length })}</h2>
                        <div id={assetsPanelId} className={cn('mt-3 space-y-2.5', !assetsOpen && 'hidden', 'lg:block')}>
                            {assets.map((asset) => (
                                <article key={`${asset.asset_kind}:${asset.id}`} className="rounded-xl bg-white p-3 shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 dark:bg-gray-950 dark:ring-gray-700">
                                    <ParadigmKindBadge kind={asset.asset_kind} />
                                    <h3 className="mt-2 text-sm font-semibold tracking-[-0.01em] text-gray-900 dark:text-gray-100">{asset.name}</h3>
                                    {asset.description ? <p className="mt-1 line-clamp-4 text-xs leading-5 text-gray-500">{asset.description}</p> : null}
                                </article>
                            ))}
                        </div>
                    </aside>

                    <section className="min-w-0 p-4 sm:p-6">
                        <label htmlFor={intentId} className="cs-paradigm-strip flex flex-col gap-2 rounded-xl bg-gradient-to-r from-[var(--cs-paradigm-soft)]/70 via-white to-white py-3 pl-4 pr-3 ring-1 ring-gray-200/80 sm:flex-row sm:items-center dark:from-blue-950/20 dark:via-gray-950 dark:to-gray-950 dark:ring-gray-800">
                            <span className="shrink-0 text-xs font-semibold text-gray-700 dark:text-gray-200">{t('paradigms.canvas.intentLabel')}</span>
                            <input id={intentId} value={intent} onChange={(event) => setIntent(event.target.value)} placeholder={t('paradigms.canvas.intentPlaceholder')} className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400" />
                            <span className="flex shrink-0 items-center gap-2">
                                <button type="button" onClick={() => void createDraft()} disabled={drafting} className="cs-paradigm-mark text-xs font-bold disabled:opacity-50">{t('paradigms.canvas.redraft')}</button>
                                {drafting ? (
                                    <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={cancelDraft}>
                                        {t('paradigms.canvas.cancelDraft')}
                                    </Button>
                                ) : null}
                            </span>
                        </label>

                        <div className="mt-6 flex items-center gap-2">
                            <ParadigmGlyph className="text-[13px]" />
                            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.canvas.aiDraft')}</h2>
                            {drafting ? <LoaderCircle className="h-3.5 w-3.5 animate-spin text-gray-400" /> : null}
                        </div>
                        <div className={cn('mt-3 grid gap-4', drafting && 'pointer-events-none opacity-60')}>
                            <DraftField label={t('paradigms.fields.title')}>
                                <Input aria-label={t('paradigms.fields.title')} value={draft.title} onChange={(event) => update('title', event.target.value)} placeholder={t('paradigms.fields.title')} className="font-semibold" />
                            </DraftField>
                            <DraftField label={t('paradigms.fields.summary')}>
                                <Textarea aria-label={t('paradigms.fields.summary')} value={draft.summary} onChange={(event) => update('summary', event.target.value)} placeholder={t('paradigms.fields.summary')} rows={2} className="resize-y" />
                            </DraftField>
                            <DraftField label={t('paradigms.fields.bodyMarkdown')}>
                                <Textarea aria-label={t('paradigms.fields.bodyMarkdown')} value={draft.body_markdown} onChange={(event) => update('body_markdown', event.target.value)} placeholder={t('paradigms.fields.bodyMarkdown')} rows={16} className="resize-y font-mono text-xs leading-6" />
                            </DraftField>
                            <DraftField label={t('paradigms.fields.applicability')}>
                                <Textarea aria-label={t('paradigms.fields.applicability')} value={draft.applicability} onChange={(event) => update('applicability', event.target.value)} placeholder={t('paradigms.fields.applicability')} rows={2} className="resize-y" />
                            </DraftField>
                        </div>
                    </section>
                </div>
            </div>
        </main>
    )
}
