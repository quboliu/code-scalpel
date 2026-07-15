'use client'

import { useEffect, useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle, Sparkles } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { api, type ParadigmDraft } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { serializeHandmadeCreate, targetKindForAssets, type CanvasAssetReference } from './canvas-model'

function emptyDraft(): ParadigmDraft {
    return { title: '', summary: '', body_markdown: '', applicability: '' }
}

export function ParadigmDraftCanvas({ assets }: { assets: CanvasAssetReference[] }) {
    const { t } = useI18n()
    const router = useRouter()
    const intentId = `paradigm-intent-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`
    const [intent, setIntent] = useState('')
    const [draft, setDraft] = useState<ParadigmDraft>(emptyDraft)
    const [drafting, setDrafting] = useState(true)
    const [saving, setSaving] = useState(false)
    const targetKind = targetKindForAssets(assets)

    const createDraft = async (nextIntent = intent) => {
        setDrafting(true)
        try {
            setDraft(await api.paradigms.createDraft({
                target_kind: targetKind,
                source_asset_refs: assets.map(({ asset_kind, id }) => ({ asset_kind, id })),
                ...(nextIntent.trim() ? { intent: nextIntent.trim() } : {}),
            }))
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t('paradigms.canvas.draftError'))
        } finally {
            setDrafting(false)
        }
    }

    useEffect(() => {
        if (assets.length > 0) void createDraft('')
        // The first draft reflects the selected sources. Intent-based redrafting is user initiated.
        // eslint-disable-next-line react-hooks/exhaustive-deps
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

    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950" data-testid="paradigm-draft-canvas">
            <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
                <header className="flex flex-wrap items-center gap-3 border-b border-gray-100 pb-4 dark:border-gray-800">
                    <div>
                        <p className="text-xs text-gray-400">{t('paradigms.canvas.selectedAssets', { count: assets.length })}</p>
                        <h1 className="text-lg font-semibold text-gray-950 dark:text-gray-100">{t('paradigms.canvas.handmadeTitle')}</h1>
                    </div>
                    <div className="ml-auto flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => router.back()}>{t('paradigms.actions.cancel')}</Button>
                        <Button size="sm" onClick={save} disabled={saving || drafting}>
                            {saving ? <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                            {t('paradigms.canvas.saveAndLink', { count: assets.length })}
                        </Button>
                    </div>
                </header>

                <div className="mt-4 grid min-h-[620px] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:grid-cols-[300px_minmax(0,1fr)] dark:border-gray-800 dark:bg-gray-950">
                    <aside className="border-b border-gray-100 bg-gray-50 p-4 lg:border-b-0 lg:border-r dark:border-gray-800 dark:bg-gray-900/40">
                        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.canvas.sourceAssets', { count: assets.length })}</h2>
                        <div className="mt-3 space-y-2.5">
                            {assets.map((asset) => (
                                <article key={`${asset.asset_kind}:${asset.id}`} className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-950">
                                    <span className="rounded bg-[var(--cs-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--cs-accent-text)]">
                                        {t(`paradigms.assetKind.${asset.asset_kind}`)}
                                    </span>
                                    <h3 className="mt-2 text-sm font-semibold text-gray-900 dark:text-gray-100">{asset.name}</h3>
                                    {asset.description ? <p className="mt-1 line-clamp-4 text-xs leading-5 text-gray-500">{asset.description}</p> : null}
                                </article>
                            ))}
                        </div>
                    </aside>

                    <section className="min-w-0 p-4 sm:p-6">
                        <label htmlFor={intentId} className="flex flex-col gap-2 rounded-lg border border-blue-200 bg-[#fbfdff] p-3 sm:flex-row sm:items-center">
                            <span className="shrink-0 text-xs font-semibold text-[var(--cs-accent-text)]">{t('paradigms.canvas.intentLabel')}</span>
                            <input id={intentId} value={intent} onChange={(event) => setIntent(event.target.value)} placeholder={t('paradigms.canvas.intentPlaceholder')} className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400" />
                            <button type="button" onClick={() => void createDraft()} disabled={drafting} className="text-xs font-semibold text-[var(--cs-accent-text)] disabled:opacity-50">{t('paradigms.canvas.redraft')}</button>
                        </label>

                        <div className="mt-5 flex items-center gap-2">
                            <Sparkles className="h-4 w-4 text-[var(--cs-accent)]" />
                            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.canvas.aiDraft')}</h2>
                            {drafting ? <LoaderCircle className="h-3.5 w-3.5 animate-spin text-gray-400" /> : null}
                        </div>
                        <div className={cn('mt-3 grid gap-3', drafting && 'pointer-events-none opacity-60')}>
                            <input aria-label={t('paradigms.fields.title')} value={draft.title} onChange={(event) => update('title', event.target.value)} placeholder={t('paradigms.fields.title')} className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold outline-none focus:border-blue-400 dark:border-gray-700 dark:bg-gray-900" />
                            <textarea aria-label={t('paradigms.fields.summary')} value={draft.summary} onChange={(event) => update('summary', event.target.value)} placeholder={t('paradigms.fields.summary')} rows={2} className="resize-y rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-blue-400 dark:border-gray-700 dark:bg-gray-900" />
                            <textarea aria-label={t('paradigms.fields.bodyMarkdown')} value={draft.body_markdown} onChange={(event) => update('body_markdown', event.target.value)} placeholder={t('paradigms.fields.bodyMarkdown')} rows={16} className="resize-y rounded-lg border border-gray-200 px-3 py-2 font-mono text-xs leading-6 outline-none focus:border-blue-400 dark:border-gray-700 dark:bg-gray-900" />
                            <textarea aria-label={t('paradigms.fields.applicability')} value={draft.applicability} onChange={(event) => update('applicability', event.target.value)} placeholder={t('paradigms.fields.applicability')} rows={2} className="resize-y rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-blue-400 dark:border-gray-700 dark:bg-gray-900" />
                        </div>
                    </section>
                </div>
            </div>
        </main>
    )
}
