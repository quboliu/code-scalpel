'use client'

import { useEffect, useMemo, useState } from 'react'
import { FileText, GitBranch, Loader2, Package, Search, X } from 'lucide-react'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { ParadigmShelfCard } from '@/components/paradigms'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Paradigm } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import type { ComposerReference, ReferenceBrowserConfig } from './types'
import { useCandidates, type GroupedCandidate } from './useCandidates'
import { candidateToComposerReference } from './useReferenceSelection'

type Props = {
    open: boolean
    onClose: () => void
    browser: ReferenceBrowserConfig
    engine?: string
    onPick: (reference: ComposerReference) => void
    onBrowseOtherReferences?: () => void
}

export function ReferenceBrowserModal({
    open,
    onClose,
    browser,
    engine,
    onPick,
    onBrowseOtherReferences,
}: Props) {
    const { locale, t } = useI18n()
    const [activeKind, setActiveKind] = useState(browser.referenceKinds[0]?.kind)
    const [query, setQuery] = useState('')

    useEffect(() => {
        if (!open) return
        setActiveKind((current) =>
            current && browser.referenceKinds.some((config) => config.kind === current)
                ? current
                : browser.referenceKinds[0]?.kind,
        )
        setQuery('')
    }, [browser.referenceKinds, open])

    const activeConfig = useMemo(
        () => browser.referenceKinds.filter((config) => config.kind === activeKind),
        [activeKind, browser.referenceKinds],
    )
    const { candidates, loading } = useCandidates(activeConfig, query, {
        engine,
        pageSize: 30,
        enabled: open,
        isolateKinds: true,
    })

    const pick = (candidate: GroupedCandidate) => {
        onPick(candidateToComposerReference(candidate))
        onClose()
    }
    const emptyLabel = activeKind === 'asset'
        ? t('composer.paradigmPicker.emptyAssets')
        : t('composer.paradigmPicker.emptyParadigms')

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose()
            }}
        >
            <DialogContent
                showCloseButton={false}
                overlayClassName="bg-slate-900/25 backdrop-blur-sm"
                className="flex h-[min(760px,90vh)] w-[calc(100%_-_1.5rem)] max-w-5xl flex-col gap-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-950 shadow-2xl dark:border-slate-800 dark:bg-slate-950 dark:text-slate-50 sm:w-[calc(100%_-_2.5rem)]"
            >
                <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                    <div>
                        <DialogTitle className="text-base font-semibold">
                            {t('composer.paradigmPicker.title')}
                        </DialogTitle>
                        <DialogDescription className="mt-0.5 text-xs text-slate-500">
                            {t('composer.paradigmPicker.search')}
                        </DialogDescription>
                    </div>
                    <DialogClose asChild>
                        <button
                            type="button"
                            aria-label={t('composer.paradigmPicker.close')}
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-900"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </DialogClose>
                </header>

                <Tabs
                    value={activeKind ?? ''}
                    onValueChange={(kind) => {
                        const nextKind = browser.referenceKinds.find((config) => config.kind === kind)?.kind
                        if (nextKind) setActiveKind(nextKind)
                    }}
                    className="flex min-h-0 flex-1 flex-col"
                >
                    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
                        <TabsList
                            aria-label={t('composer.paradigmPicker.title')}
                            className="h-auto flex-wrap justify-start gap-2 bg-transparent p-0"
                        >
                        {browser.referenceKinds.map((config) => (
                            <TabsTrigger
                                key={config.kind}
                                value={config.kind}
                                className="rounded-full border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 shadow-none transition hover:bg-slate-50 data-[state=active]:border-blue-200 data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 data-[state=active]:shadow-none dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900 dark:data-[state=active]:border-blue-800 dark:data-[state=active]:bg-blue-950/40 dark:data-[state=active]:text-blue-300"
                            >
                                {config.browseLabel ?? config.label}
                            </TabsTrigger>
                        ))}
                        </TabsList>
                        <label className="relative ml-auto min-w-56 flex-1 sm:max-w-sm">
                            <span className="sr-only">{t('composer.paradigmPicker.search')}</span>
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                autoFocus
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder={t('composer.paradigmPicker.search')}
                                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-slate-800 dark:bg-slate-950 dark:focus:ring-blue-950"
                            />
                        </label>
                    </div>

                    <TabsContent
                        value={activeKind ?? ''}
                        className="mt-0 min-h-0 flex-1 overflow-y-auto p-5"
                    >
                    {loading && candidates.length === 0 ? (
                        <div className="flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {t('composer.loading')}
                        </div>
                    ) : candidates.length === 0 ? (
                        <div className="flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500 dark:border-slate-800">
                            <Search className="mb-3 h-5 w-5" />
                            {emptyLabel}
                        </div>
                    ) : (
                        <AssetGrid className="xl:grid-cols-3">
                            {candidates.map((candidate) => {
                                const reference = candidateToComposerReference(candidate)
                                const paradigm = candidate.item.meta?.paradigm as Paradigm | undefined
                                if (reference.kind === 'paradigm' && paradigm) {
                                    return (
                                        <ParadigmShelfCard
                                            key={`paradigm:${reference.id}`}
                                            item={{ paradigm }}
                                            locale={locale}
                                            t={t}
                                            selectAriaLabel={t('composer.paradigmPicker.selectItem', {
                                                title: candidate.item.name,
                                            })}
                                            onSelect={() => pick(candidate)}
                                        />
                                    )
                                }
                                return (
                                    <ReferenceAssetCard
                                        key={reference.kind === 'asset' ? `asset:${reference.assetKind}:${reference.id}` : `${reference.kind}:${reference.id}`}
                                        candidate={candidate}
                                        reference={reference}
                                        onSelect={() => pick(candidate)}
                                    />
                                )
                            })}
                        </AssetGrid>
                    )}
                    </TabsContent>
                </Tabs>
                {onBrowseOtherReferences ? (
                    <footer className="flex justify-end border-t border-slate-200 px-5 py-3 dark:border-slate-800">
                        <button
                            type="button"
                            onClick={onBrowseOtherReferences}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-blue-950/30 dark:hover:text-blue-300"
                        >
                            {t('composer.paradigmPicker.browseOther')}
                        </button>
                    </footer>
                ) : null}
            </DialogContent>
        </Dialog>
    )
}

function ReferenceAssetCard({
    candidate,
    reference,
    onSelect,
}: {
    candidate: GroupedCandidate
    reference: ComposerReference
    onSelect: () => void
}) {
    const { t } = useI18n()
    const assetKind = reference.kind === 'asset' ? reference.assetKind : null
    const Icon = assetKind === 'document' ? FileText : assetKind === 'diagram' ? GitBranch : Package
    return (
        <button
            type="button"
            onClick={onSelect}
            className="group flex min-h-[178px] w-full flex-col rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_5px_18px_rgb(37_99_235/0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 dark:border-slate-800 dark:bg-slate-950"
        >
            <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                    <Icon className="h-4 w-4" />
                </span>
                {assetKind ? (
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                        {t(`paradigms.targetKind.${assetKind}`)}
                    </span>
                ) : null}
                {reference.kind === 'asset' ? (
                    <span className="ml-auto rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300">
                        {t('composer.paradigmPicker.assetCount', { count: reference.paradigmCount })}
                    </span>
                ) : null}
            </div>
            <h3 className="mt-3 line-clamp-2 text-[15px] font-semibold leading-5 text-slate-950 group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
                {candidate.item.name}
            </h3>
            {candidate.item.meta?.description || candidate.item.meta?.sub ? (
                <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-500">
                    {String(candidate.item.meta.description ?? candidate.item.meta.sub)}
                </p>
            ) : null}
            <span className="mt-auto pt-4 text-xs font-medium text-blue-600 dark:text-blue-300">
                {t('composer.paradigmPicker.select')}
            </span>
        </button>
    )
}
