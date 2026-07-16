'use client'

import { ChevronDown, Loader2 } from 'lucide-react'

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ResolvedParadigmReference } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { ParadigmOriginBadge } from './ParadigmOriginBadge'
import { useParadigmPeek } from './ParadigmPeekDrawer'

type SelectedReference = {
    kind: string
    id: string
    label?: string
    paradigmCount?: number
}

export interface ResolvedReferencesIndicatorProps {
    resolvedReferences?: readonly ResolvedParadigmReference[]
    selectedReferences?: readonly SelectedReference[]
    active?: boolean
    className?: string
}

function selectedParadigmCount(references: readonly SelectedReference[]): number {
    return references.reduce((total, reference) => {
        if (reference.kind === 'paradigm') return total + 1
        if (reference.kind !== 'asset') return total
        return total + Math.max(0, reference.paradigmCount ?? 0)
    }, 0)
}

/**
 * Shows the exact paradigm snapshot used by a generation run or conversation.
 * While a request is still resolving, selected Composer labels provide the
 * human-readable summary without pretending that resolution has completed.
 */
export function ResolvedReferencesIndicator({
    resolvedReferences = [],
    selectedReferences = [],
    active = false,
    className,
}: ResolvedReferencesIndicatorProps) {
    const { t } = useI18n()
    const { openParadigm } = useParadigmPeek()
    const selectedParadigmReferences = selectedReferences.filter(
        (reference) => reference.kind === 'paradigm' || reference.kind === 'asset',
    )
    const hasResolvedReferences = resolvedReferences.length > 0
    const resolving = active && !hasResolvedReferences && selectedParadigmReferences.length > 0

    if (!hasResolvedReferences && !resolving) return null

    const selectedSummary = selectedParadigmReferences[0]?.label?.trim() || selectedParadigmReferences[0]?.id
    const resolvedSummary = resolvedReferences[0]?.title
    const name = selectedSummary || resolvedSummary || t('paradigms.references.activeFallback')
    const count = hasResolvedReferences
        ? resolvedReferences.length
        : selectedParadigmCount(selectedParadigmReferences)
    const chipLabel = t('paradigms.references.active', { name, count })

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className={cn(
                        'inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300',
                        className,
                    )}
                    data-testid="resolved-references-trigger"
                >
                    {resolving ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden="true" /> : null}
                    <span className="truncate">{chipLabel}</span>
                    <ChevronDown className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent
                align="start"
                className="max-h-[min(70vh,28rem)] w-[min(22rem,calc(100vw-2rem))] space-y-1 overflow-y-auto rounded-xl p-2"
                aria-label={t('paradigms.references.details')}
            >
                {resolving ? (
                    <div
                        className="flex items-center gap-2 rounded-lg px-2.5 py-3 text-xs text-muted-foreground"
                        data-testid="resolved-references-resolving"
                    >
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>{t('paradigms.references.resolving')}</span>
                    </div>
                ) : (
                    resolvedReferences.map((reference, index) => (
                        <DropdownMenuItem
                            key={`${reference.paradigm_id}:${reference.via_asset?.asset_kind ?? 'direct'}:${reference.via_asset?.id ?? 'direct'}:${index}`}
                            asChild
                            className="p-0 focus:bg-blue-50"
                        >
                            <button
                                type="button"
                                onClick={() => openParadigm(reference.paradigm_id)}
                                aria-label={t('paradigms.references.open', { title: reference.title })}
                                className="block w-full rounded-lg border border-transparent px-2.5 py-2 text-left hover:border-blue-100 hover:bg-blue-50/70 dark:hover:border-blue-900 dark:hover:bg-blue-950/30"
                            >
                                <span className="flex min-w-0 items-center gap-2">
                                    <ParadigmOriginBadge origin={reference.origin} className="px-1.5 py-0 text-[9px]" />
                                    <strong className="min-w-0 flex-1 truncate text-[12px] text-foreground">
                                        {reference.title}
                                    </strong>
                                    <span className="shrink-0 text-[10px] font-normal text-muted-foreground">
                                        {reference.latest_version_no === 0
                                            ? t('paradigms.references.draftVersion')
                                            : t('paradigms.references.version', { version: reference.latest_version_no })}
                                    </span>
                                </span>

                                {reference.via_asset || reference.truncated ? (
                                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-normal text-muted-foreground">
                                        {reference.via_asset ? (
                                            <span className="min-w-0 truncate">
                                                {t('paradigms.references.viaAsset', {
                                                    kind: t(`paradigms.assetKind.${reference.via_asset.asset_kind}`),
                                                    id: reference.via_asset.id,
                                                })}
                                            </span>
                                        ) : null}
                                        {reference.truncated ? (
                                            <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                                                {t('paradigms.references.truncated')}
                                            </span>
                                        ) : null}
                                    </span>
                                ) : null}
                            </button>
                        </DropdownMenuItem>
                    ))
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
