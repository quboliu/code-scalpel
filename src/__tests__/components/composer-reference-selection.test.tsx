import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
    appendComposerReference,
    candidateToComposerReference,
    removeComposerReference,
    useReferenceSelection,
    type ComposerReference,
} from '@/components/composer'
import type { GroupedCandidate } from '@/components/composer/useCandidates'

const existingReferences: ComposerReference[] = [
    { kind: 'codeset', id: 'codeset-1', label: 'zod' },
    { kind: 'diagram_set', id: 'diagram-1', label: '架构图' },
]

const candidates: GroupedCandidate[] = [
    {
        kind: 'writing_paradigm',
        item: { id: 'template-v1', name: '技术设计文档 v1' },
    },
]

function Probe({
    references,
    candidateList = candidates,
    onReferencesChange,
    onAfterConfirm,
}: {
    references: ComposerReference[]
    candidateList?: GroupedCandidate[]
    onReferencesChange: (next: ComposerReference[]) => void
    onAfterConfirm?: () => void
}) {
    const { confirmReference, selectReferenceCandidate, removeReference } = useReferenceSelection({
        references,
        candidates: candidateList,
        onReferencesChange,
        onAfterConfirm,
    })

    return (
        <>
            <button type="button" onClick={() => selectReferenceCandidate(0)}>
                select candidate
            </button>
            <button
                type="button"
                onClick={() => confirmReference({ kind: 'codeset', id: 'codeset-1', label: 'zod' })}
            >
                confirm duplicate
            </button>
            <button
                type="button"
                onClick={() => removeReference({ kind: 'diagram_set', id: 'diagram-1', label: '架构图' })}
            >
                remove reference
            </button>
        </>
    )
}

describe('composer reference selection', () => {
    it('maps a grouped candidate into a structured composer reference', () => {
        expect(candidateToComposerReference(candidates[0])).toEqual({
            kind: 'writing_paradigm',
            id: 'template-v1',
            label: '技术设计文档 v1',
        })
    })

    it('appends a new reference while preserving existing references', () => {
        const next = appendComposerReference(existingReferences, {
            kind: 'writing_paradigm',
            id: 'template-v1',
            label: '技术设计文档 v1',
        })

        expect(next).toEqual([
            ...existingReferences,
            { kind: 'writing_paradigm', id: 'template-v1', label: '技术设计文档 v1' },
        ])
    })

    it('does not append duplicate references with the same kind and id', () => {
        const next = appendComposerReference(existingReferences, {
            kind: 'codeset',
            id: 'codeset-1',
            label: 'zod copy',
        })

        expect(next).toBe(existingReferences)
    })

    it('preserves asset metadata and includes assetKind in identity', () => {
        const assetCandidate: GroupedCandidate = {
            kind: 'asset',
            item: {
                id: 'shared-id',
                name: '参照资产',
                reference: {
                    kind: 'asset',
                    assetKind: 'document',
                    id: 'shared-id',
                    label: '参照资产',
                    paradigmCount: 2,
                },
            },
        }
        const documentRef = candidateToComposerReference(assetCandidate)
        expect(documentRef).toEqual({
            kind: 'asset',
            assetKind: 'document',
            id: 'shared-id',
            label: '参照资产',
            paradigmCount: 2,
        })

        const next = appendComposerReference([documentRef], {
            kind: 'asset',
            assetKind: 'diagram',
            id: 'shared-id',
            label: '同 UUID 图集',
            paradigmCount: 1,
        })
        expect(next).toHaveLength(2)
    })

    it('removes only references with the same kind and id', () => {
        expect(
            removeComposerReference(existingReferences, {
                kind: 'diagram_set',
                id: 'diagram-1',
                label: '架构图',
            }),
        ).toEqual([{ kind: 'codeset', id: 'codeset-1', label: 'zod' }])
    })

    it('selects candidates through the hook and runs the post-confirm callback', () => {
        const onReferencesChange = vi.fn()
        const onAfterConfirm = vi.fn()

        render(
            <Probe
                references={existingReferences}
                onReferencesChange={onReferencesChange}
                onAfterConfirm={onAfterConfirm}
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: 'select candidate' }))

        expect(onReferencesChange).toHaveBeenCalledWith([
            ...existingReferences,
            { kind: 'writing_paradigm', id: 'template-v1', label: '技术设计文档 v1' },
        ])
        expect(onAfterConfirm).toHaveBeenCalledTimes(1)
    })

    it('confirms duplicate references without emitting a duplicate change', () => {
        const onReferencesChange = vi.fn()
        const onAfterConfirm = vi.fn()

        render(
            <Probe
                references={existingReferences}
                onReferencesChange={onReferencesChange}
                onAfterConfirm={onAfterConfirm}
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: 'confirm duplicate' }))

        expect(onReferencesChange).not.toHaveBeenCalled()
        expect(onAfterConfirm).toHaveBeenCalledTimes(1)
    })

    it('ignores missing candidate indexes', () => {
        const onReferencesChange = vi.fn()
        const onAfterConfirm = vi.fn()

        render(
            <Probe
                references={existingReferences}
                candidateList={[]}
                onReferencesChange={onReferencesChange}
                onAfterConfirm={onAfterConfirm}
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: 'select candidate' }))

        expect(onReferencesChange).not.toHaveBeenCalled()
        expect(onAfterConfirm).not.toHaveBeenCalled()
    })

    it('removes references through the hook', () => {
        const onReferencesChange = vi.fn()

        render(<Probe references={existingReferences} onReferencesChange={onReferencesChange} />)

        fireEvent.click(screen.getByRole('button', { name: 'remove reference' }))

        expect(onReferencesChange).toHaveBeenCalledWith([
            { kind: 'codeset', id: 'codeset-1', label: 'zod' },
        ])
    })
})
