'use client'

import { useCallback } from 'react'
import type { ComposerReference } from './types'
import type { GroupedCandidate } from './useCandidates'

type UseReferenceSelectionOptions = {
    references: ComposerReference[]
    candidates: GroupedCandidate[]
    onReferencesChange: (next: ComposerReference[]) => void
    onAfterConfirm?: () => void
}

export function composerReferenceKey(reference: ComposerReference): string {
    return reference.kind === 'asset'
        ? `${reference.kind}:${reference.assetKind}:${reference.id}`
        : `${reference.kind}:${reference.id}`
}

function sameReference(a: ComposerReference, b: ComposerReference) {
    return composerReferenceKey(a) === composerReferenceKey(b)
}

export function candidateToComposerReference(candidate: GroupedCandidate): ComposerReference {
    if (candidate.item.reference) {
        return {
            ...candidate.item.reference,
            id: candidate.item.id,
            label: candidate.item.reference.label ?? candidate.item.name,
        }
    }
    if (candidate.kind === 'asset') {
        throw new Error('Asset candidates must provide a structured reference')
    }
    return {
        kind: candidate.kind,
        id: candidate.item.id,
        label: candidate.item.name,
    }
}

export function appendComposerReference(
    references: ComposerReference[],
    ref: ComposerReference,
): ComposerReference[] {
    return references.some((existing) => sameReference(existing, ref)) ? references : [...references, ref]
}

export function removeComposerReference(
    references: ComposerReference[],
    ref: ComposerReference,
): ComposerReference[] {
    return references.filter((existing) => !sameReference(existing, ref))
}

export function useReferenceSelection({
    references,
    candidates,
    onReferencesChange,
    onAfterConfirm,
}: UseReferenceSelectionOptions) {
    const confirmReference = useCallback(
        (ref: ComposerReference) => {
            const next = appendComposerReference(references, ref)
            if (next !== references) onReferencesChange(next)
            onAfterConfirm?.()
        },
        [references, onReferencesChange, onAfterConfirm],
    )

    const selectReferenceCandidate = useCallback(
        (index: number) => {
            const candidate = candidates[index]
            if (!candidate) return
            confirmReference(candidateToComposerReference(candidate))
        },
        [candidates, confirmReference],
    )

    const removeReference = useCallback(
        (ref: ComposerReference) => {
            onReferencesChange(removeComposerReference(references, ref))
        },
        [references, onReferencesChange],
    )

    return {
        confirmReference,
        selectReferenceCandidate,
        removeReference,
    }
}
