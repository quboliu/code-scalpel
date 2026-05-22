import { describe, it, expect } from 'vitest'
import {
    extractPackage,
    derivePackage,
    deriveDisplayLabel,
    shortenLabel,
    getNodeTypeStyle,
    getEdgeTypeStyle,
    createGraphState,
    NODE_TYPE_STYLES,
    DEFAULT_NODE_STYLE,
    EDGE_TYPE_STYLES,
    DEFAULT_EDGE_STYLE,
} from '@/app/(dashboard)/codesets/[id]/graph/_legacy/lib/types'

describe('extractPackage', () => {
    it('returns unknown for empty string', () => {
        expect(extractPackage('')).toBe('unknown')
    })

    it('extracts from receiver syntax (*Foo)', () => {
        expect(extractPackage('(*Foo).Method')).toBe('Foo')
    })

    it('extracts from dotted name', () => {
        expect(extractPackage('pkg.Function')).toBe('pkg')
    })

    it('returns unknown for bare name', () => {
        expect(extractPackage('main')).toBe('unknown')
    })
})

describe('derivePackage', () => {
    it('uses props.package when available', () => {
        expect(derivePackage('label', 'Function', { package: 'myPkg' })).toBe('myPkg')
    })

    it('extracts from qualified_name with @', () => {
        expect(derivePackage('label', 'Function', { qualified_name: 'func@github.com/foo/bar.Baz' })).toBe('github.com/foo/bar')
    })

    it('extracts from qualified_name with dots', () => {
        expect(derivePackage('label', 'Function', { qualified_name: 'com.example.MyClass' })).toBe('com.example')
    })

    it('returns label for Package type', () => {
        expect(derivePackage('myPackage', 'Package', {})).toBe('myPackage')
    })

    it('falls back to extractPackage', () => {
        expect(derivePackage('pkg.Func', 'Function', {})).toBe('pkg')
    })
})

describe('deriveDisplayLabel', () => {
    it('returns name from props when available', () => {
        expect(deriveDisplayLabel('full.name', 'Function', { name: 'ShortName' })).toBe('ShortName')
    })

    it('extracts last segment from qualified_name', () => {
        expect(deriveDisplayLabel('label', 'Function', { qualified_name: 'pkg.Class.Method' })).toBe('Method')
    })

    it('handles @ in qualified_name', () => {
        expect(deriveDisplayLabel('label', 'Function', { qualified_name: 'f@github.com/foo.Bar' })).toBe('Bar')
    })

    it('returns afterAt for Package type', () => {
        expect(deriveDisplayLabel('label', 'Package', { qualified_name: 'p@github.com/foo' })).toBe('github.com/foo')
    })
})

describe('shortenLabel', () => {
    it('returns empty for empty input', () => {
        expect(shortenLabel('')).toBe('')
    })

    it('returns label if short enough', () => {
        expect(shortenLabel('ShortName')).toBe('ShortName')
    })

    it('truncates long dotted name', () => {
        const result = shortenLabel('very.long.package.name.FunctionName')
        expect(result).toMatch(/^\.\.\./)
        expect(result.length).toBeLessThanOrEqual(20)
    })

    it('truncates long plain name', () => {
        const result = shortenLabel('VeryLongFunctionNameThatExceedsTwenty')
        expect(result).toMatch(/\.\.\.$/)
        expect(result.length).toBe(20)
    })
})

describe('getNodeTypeStyle', () => {
    it('returns style for known type', () => {
        expect(getNodeTypeStyle('Function')).toBe(NODE_TYPE_STYLES.Function)
    })

    it('returns default for unknown type', () => {
        expect(getNodeTypeStyle('NonExistent')).toBe(DEFAULT_NODE_STYLE)
    })

    it('returns default for undefined', () => {
        expect(getNodeTypeStyle(undefined)).toBe(DEFAULT_NODE_STYLE)
    })
})

describe('getEdgeTypeStyle', () => {
    it('returns style for known type', () => {
        expect(getEdgeTypeStyle('CALLS')).toBe(EDGE_TYPE_STYLES.CALLS)
    })

    it('returns default for unknown type', () => {
        expect(getEdgeTypeStyle('UNKNOWN')).toBe(DEFAULT_EDGE_STYLE)
    })
})

describe('createGraphState', () => {
    it('creates empty state', () => {
        const state = createGraphState()
        expect(state.allNodes).toEqual([])
        expect(state.allEdges).toEqual([])
        expect(state.visibleNodes.size).toBe(0)
        expect(state.expandedNodes.size).toBe(0)
        expect(state.nodeMap.size).toBe(0)
    })
})
