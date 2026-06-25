import { describe, expect, it } from 'vitest'

import {
    CARDS_FILE_CATEGORY_COLORS,
    CARDS_NODE_TYPE_COLORS,
    cardsSymbolKindColor,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsNodeColors'

describe('Cards UA node color semantics', () => {
    it('maps top-level node types and file categories to UA theme variables', () => {
        expect(CARDS_NODE_TYPE_COLORS.package).toBe('var(--color-node-module)')
        expect(CARDS_NODE_TYPE_COLORS.file).toBe('var(--color-node-file)')
        expect(CARDS_NODE_TYPE_COLORS.symbol).toBe('var(--color-node-function)')
        expect(CARDS_FILE_CATEGORY_COLORS.code).toBe('var(--color-node-function)')
        expect(CARDS_FILE_CATEGORY_COLORS.config).toBe('var(--color-node-config)')
        expect(CARDS_FILE_CATEGORY_COLORS.docs).toBe('var(--color-node-document)')
        expect(CARDS_FILE_CATEGORY_COLORS.domain).toBe('var(--color-node-schema)')
    })

    it('maps symbol kinds to stable UA node color variables', () => {
        expect(cardsSymbolKindColor('Method')).toBe('var(--color-node-function)')
        expect(cardsSymbolKindColor('Function')).toBe('var(--color-node-function)')
        expect(cardsSymbolKindColor('Struct')).toBe('var(--color-node-class)')
        expect(cardsSymbolKindColor('Interface')).toBe('var(--color-node-class)')
        expect(cardsSymbolKindColor('Enum')).toBe('var(--color-node-schema)')
        expect(cardsSymbolKindColor('Constant')).toBe('var(--color-node-resource)')
        expect(cardsSymbolKindColor('HTTP Handler')).toBe('var(--color-node-endpoint)')
        expect(cardsSymbolKindColor('')).toBe('var(--color-node-function)')
    })
})
