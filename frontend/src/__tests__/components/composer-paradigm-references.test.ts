import { describe, expect, it } from 'vitest'
import {
    isParadigmComposerReference,
    serializeParadigmReferences,
    type ComposerReference,
} from '@/components/composer'

describe('S4b composer paradigm reference serialization', () => {
    it('strictly projects paradigm and asset chips to the generated wire contract', () => {
        const references: ComposerReference[] = [
            { kind: 'paradigm', id: 'paradigm-1', label: '章法' },
            {
                kind: 'asset',
                assetKind: 'diagram',
                id: 'diagram-1',
                label: '架构图',
                paradigmCount: 3,
            },
            { kind: 'codeset', id: 'codeset-1', label: 'legacy context' },
        ]

        expect(serializeParadigmReferences(references)).toEqual([
            { kind: 'paradigm', id: 'paradigm-1' },
            { kind: 'asset', asset_kind: 'diagram', id: 'diagram-1' },
        ])
        expect(references.filter(isParadigmComposerReference)).toEqual(references.slice(0, 2))
    })
})
