'use client'

import { X, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { referenceKindFallbackIcon, referenceKindPresentation } from './referencePresentation'
import type { ComposerReference, ReferenceKindConfig } from './types'
import { composerReferenceKey } from './useReferenceSelection'

/**
 * ReferenceTray — removable chips for confirmed `@` references (ADR 0015 §十,
 * 托盘模式). Modelled after doc's DocContextTray chip row: the textarea keeps
 * plain text; references live as structured chips here, never as inline tokens.
 *
 * Chip tone is keyed off kind so the user can eyeball codeset vs diagram vs doc
 * at a glance. Icon falls back to the registry's per-kind icon when present.
 */

type Props = {
    references: ComposerReference[]
    referenceKinds: ReferenceKindConfig[]
    onRemove: (ref: ComposerReference) => void
}

export function ReferenceTray({ references, referenceKinds, onRemove }: Props) {
    const { t } = useI18n()
    if (references.length === 0) return null

    return (
        <div className="flex flex-wrap gap-1.5">
            {references.map((ref) => {
                const presentation = referenceKindPresentation(referenceKinds, ref.kind, {
                    iconClassName: 'h-3 w-3',
                })
                const config = referenceKinds.find((candidate) => candidate.kind === ref.kind)
                const subtitle = config?.formatReferenceSubtitle?.(ref)
                const icon = ref.kind === 'asset'
                    ? referenceKindFallbackIcon(
                          ref.assetKind === 'diagram' ? 'diagram_set' : ref.assetKind,
                          'h-3 w-3',
                      )
                    : presentation.icon
                if (!subtitle && ref.kind !== 'asset') {
                    return (
                        <span
                            key={composerReferenceKey(ref)}
                            className={`inline-flex max-w-[180px] items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${presentation.tone}`}
                        >
                            <span className="shrink-0">{presentation.icon}</span>
                            <span className="truncate" title={ref.label ?? ref.id}>
                                {ref.label ?? ref.id}
                            </span>
                            <button
                                type="button"
                                aria-label={t('composer.reference.remove')}
                                onClick={() => onRemove(ref)}
                                className="ml-0.5 shrink-0 opacity-60 hover:opacity-100"
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </span>
                    )
                }
                return (
                    <span
                        key={composerReferenceKey(ref)}
                        className={`inline-flex max-w-[220px] items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${presentation.tone}`}
                    >
                        <span className="shrink-0">{icon}</span>
                        <span className="min-w-0" title={ref.label ?? ref.id}>
                            <span className="block truncate">{ref.label ?? ref.id}</span>
                            {subtitle ? (
                                <span className="block truncate text-[9px] font-normal opacity-75">{subtitle}</span>
                            ) : null}
                        </span>
                        <button
                            type="button"
                            aria-label={t('composer.reference.remove')}
                            onClick={() => onRemove(ref)}
                            className="ml-0.5 shrink-0 opacity-60 hover:opacity-100"
                        >
                            <X className="h-3 w-3" />
                        </button>
                    </span>
                )
            })}
        </div>
    )
}

// Re-exported so callers can build kind icons without importing lucide directly.
export type { LucideIcon }
