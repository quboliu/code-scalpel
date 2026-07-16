'use client'

import { useEffect, useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'

import { ParadigmGlyph } from './ParadigmGlyph'
import { ParadigmOriginBadge } from './ParadigmOriginBadge'
import { isConflictLine, serializeFusionCreate } from './canvas-model'
import { Button } from '@/components/ui/button'
import { api, type FusionParadigmDraft, type Paradigm, type ParadigmDraftAssetReference } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

export function ConflictAnnotations({ markdown }: { markdown: string }) {
    const conflicts = markdown.split('\n').filter(isConflictLine)
    if (conflicts.length === 0) return null
    return (
        <div className="space-y-2" data-testid="fusion-conflicts">
            {conflicts.map((line, index) => (
                <p key={`${line}-${index}`} className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                    <span className="mr-1 font-semibold">⚠</span>{line.replace(/^\s*(?:[-*>]\s*)?⚠?\s*/, '')}
                </p>
            ))}
        </div>
    )
}

export function FusionParadigmCanvas({ paradigms }: { paradigms: Paradigm[] }) {
    const { t } = useI18n()
    const router = useRouter()
    const inheritedId = `fusion-inheritance-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`
    const [draft, setDraft] = useState<FusionParadigmDraft | null>(null)
    const [inherited, setInherited] = useState<ParadigmDraftAssetReference[]>([])
    const [drafting, setDrafting] = useState(true)
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        if (paradigms.length < 2) {
            setDrafting(false)
            return
        }
        let active = true
        void api.paradigms.createFusionDraft({ paradigm_ids: paradigms.map((paradigm) => paradigm.id) })
            .then((response) => {
                if (!active) return
                setDraft(response)
                setInherited(response.inherited_asset_links)
            })
            .catch((error) => toast.error(error instanceof Error ? error.message : t('paradigms.fusion.draftError')))
            .finally(() => active && setDrafting(false))
        return () => { active = false }
    }, [paradigms, t])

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
                <div className="mx-auto max-w-3xl px-4 py-10">
                    <h1 className="text-xl font-semibold">{t('paradigms.fusion.title')}</h1>
                    <p className="mt-2 text-sm text-gray-500">{t('paradigms.fusion.selectAtLeastTwo')}</p>
                    <Button className="mt-5" onClick={() => router.push('/paradigms')}>{t('paradigms.fusion.backToShelf')}</Button>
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
                        <Button variant="outline" size="sm" onClick={() => router.back()}>{t('paradigms.actions.cancel')}</Button>
                        <Button size="sm" disabled={!draft || drafting || saving} onClick={() => void save()}>
                            {saving ? <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}{t('paradigms.fusion.confirm')}
                        </Button>
                    </div>
                </header>
                <div className="mt-4 grid min-h-[620px] overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 lg:grid-cols-[300px_minmax(0,1fr)] dark:bg-gray-950 dark:ring-gray-800">
                    <aside className="border-b border-gray-100 bg-gray-50/70 p-4 lg:border-b-0 lg:border-r dark:border-gray-800 dark:bg-gray-900/40">
                        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.fusion.sourceParadigms')}</h2>
                        <div className="mt-3 space-y-2.5">
                            {paradigms.map((paradigm) => <article key={paradigm.id} className="rounded-xl bg-white p-3 shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 dark:bg-gray-950 dark:ring-gray-700"><ParadigmOriginBadge origin={paradigm.origin} /><h3 className="mt-2 text-sm font-semibold">{paradigm.title}</h3><p className="mt-1 line-clamp-3 text-xs leading-5 text-gray-500">{paradigm.summary}</p></article>)}
                        </div>
                    </aside>
                    <section className="min-w-0 p-4 sm:p-6">
                        <div className="flex items-center gap-2"><ParadigmGlyph className="text-[13px]" /><h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.fusion.aiDraft')}</h2>{drafting ? <LoaderCircle className="h-3.5 w-3.5 animate-spin text-gray-400" /> : null}</div>
                        {draft ? <div className="mt-3 grid gap-3"><input aria-label={t('paradigms.fields.title')} value={draft.title} onChange={(event) => update('title', event.target.value)} className="rounded-lg bg-white px-3 py-2 text-sm font-semibold outline-none ring-1 ring-gray-200 transition-shadow focus:ring-2 focus:ring-[var(--cs-accent)]/40 dark:bg-gray-900 dark:ring-gray-700" /><textarea aria-label={t('paradigms.fields.summary')} value={draft.summary} onChange={(event) => update('summary', event.target.value)} rows={2} className="resize-y rounded-lg bg-white px-3 py-2 text-sm outline-none ring-1 ring-gray-200 transition-shadow focus:ring-2 focus:ring-[var(--cs-accent)]/40 dark:bg-gray-900 dark:ring-gray-700" /><ConflictAnnotations markdown={draft.body_markdown} /><textarea aria-label={t('paradigms.fields.bodyMarkdown')} value={draft.body_markdown} onChange={(event) => update('body_markdown', event.target.value)} rows={13} className="resize-y rounded-lg bg-white px-3 py-2 font-mono text-xs leading-6 outline-none ring-1 ring-gray-200 transition-shadow focus:ring-2 focus:ring-[var(--cs-accent)]/40 dark:bg-gray-900 dark:ring-gray-700" /><textarea aria-label={t('paradigms.fields.applicability')} value={draft.applicability} onChange={(event) => update('applicability', event.target.value)} rows={2} className="resize-y rounded-lg bg-white px-3 py-2 text-sm outline-none ring-1 ring-gray-200 transition-shadow focus:ring-2 focus:ring-[var(--cs-accent)]/40 dark:bg-gray-900 dark:ring-gray-700" /></div> : null}
                        <fieldset className="mt-6"><legend className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">{t('paradigms.fusion.inheritance')}</legend><div className="mt-2 space-y-2">{(draft?.inherited_asset_links ?? []).map((asset) => { const checked = inherited.some((item) => item.asset_kind === asset.asset_kind && item.id === asset.id); const inputId = `${inheritedId}-${asset.asset_kind}-${asset.id}`; return <label key={inputId} htmlFor={inputId} className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"><input id={inputId} type="checkbox" checked={checked} onChange={() => toggleAsset(asset)} /><span>{t(`paradigms.assetKind.${asset.asset_kind}`)}</span><span className="font-mono text-xs text-gray-400">{asset.id.slice(0, 8)}…</span></label> })}</div></fieldset>
                    </section>
                </div>
            </div>
        </main>
    )
}
