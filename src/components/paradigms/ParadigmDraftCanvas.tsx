'use client'

import { useEffect, useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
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
                            <Button variant="outline" size="sm" className="h-8 rounded-full px-3.5" onClick={() => router.back()}>{t('paradigms.actions.cancel')}</Button>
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
                        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.canvas.sourceAssets', { count: assets.length })}</h2>
                        <div className="mt-3 space-y-2.5">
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
                            <button type="button" onClick={() => void createDraft()} disabled={drafting} className="cs-paradigm-mark shrink-0 text-xs font-bold disabled:opacity-50">{t('paradigms.canvas.redraft')}</button>
                        </label>

                        <div className="mt-6 flex items-center gap-2">
                            <ParadigmGlyph className="text-[13px]" />
                            <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.canvas.aiDraft')}</h2>
                            {drafting ? <LoaderCircle className="h-3.5 w-3.5 animate-spin text-gray-400" /> : null}
                        </div>
                        <div className={cn('mt-3 grid gap-4', drafting && 'pointer-events-none opacity-60')}>
                            <DraftField label={t('paradigms.fields.title')}>
                                <input aria-label={t('paradigms.fields.title')} value={draft.title} onChange={(event) => update('title', event.target.value)} placeholder={t('paradigms.fields.title')} className="w-full rounded-lg bg-white px-3 py-2 text-sm font-semibold outline-none ring-1 ring-gray-200 transition-shadow focus:ring-2 focus:ring-[var(--cs-accent)]/40 dark:bg-gray-900 dark:ring-gray-700" />
                            </DraftField>
                            <DraftField label={t('paradigms.fields.summary')}>
                                <textarea aria-label={t('paradigms.fields.summary')} value={draft.summary} onChange={(event) => update('summary', event.target.value)} placeholder={t('paradigms.fields.summary')} rows={2} className="w-full resize-y rounded-lg bg-white px-3 py-2 text-sm outline-none ring-1 ring-gray-200 transition-shadow focus:ring-2 focus:ring-[var(--cs-accent)]/40 dark:bg-gray-900 dark:ring-gray-700" />
                            </DraftField>
                            <DraftField label={t('paradigms.fields.bodyMarkdown')}>
                                <textarea aria-label={t('paradigms.fields.bodyMarkdown')} value={draft.body_markdown} onChange={(event) => update('body_markdown', event.target.value)} placeholder={t('paradigms.fields.bodyMarkdown')} rows={16} className="w-full resize-y rounded-lg bg-white px-3 py-2 font-mono text-xs leading-6 outline-none ring-1 ring-gray-200 transition-shadow focus:ring-2 focus:ring-[var(--cs-accent)]/40 dark:bg-gray-900 dark:ring-gray-700" />
                            </DraftField>
                            <DraftField label={t('paradigms.fields.applicability')}>
                                <textarea aria-label={t('paradigms.fields.applicability')} value={draft.applicability} onChange={(event) => update('applicability', event.target.value)} placeholder={t('paradigms.fields.applicability')} rows={2} className="w-full resize-y rounded-lg bg-white px-3 py-2 text-sm outline-none ring-1 ring-gray-200 transition-shadow focus:ring-2 focus:ring-[var(--cs-accent)]/40 dark:bg-gray-900 dark:ring-gray-700" />
                            </DraftField>
                        </div>
                    </section>
                </div>
            </div>
        </main>
    )
}
