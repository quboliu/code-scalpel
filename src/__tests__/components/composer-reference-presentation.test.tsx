import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
    candidateSubtitle,
    isRenderableDiagramEngine,
    referenceKindDescription,
    referenceKindIcon,
    referenceKindLabel,
    referenceKindPresentation,
    referenceKindTone,
} from '@/components/composer/referencePresentation'
import type { ReferenceKindConfig } from '@/components/composer'

describe('reference presentation catalog', () => {
    it('resolves labels from the surface registry and descriptions from the shared catalog', () => {
        const referenceKinds: ReferenceKindConfig[] = [
            {
                kind: 'codeset',
                label: 'Codeset',
                fetch: async () => ({ items: [] }),
            },
        ]

        expect(referenceKindLabel(referenceKinds, 'codeset')).toBe('Codeset')
        expect(referenceKindLabel(referenceKinds, 'document')).toBe('document')
        expect(referenceKindDescription('diagram_set')).toBe('Rendered diagram')
        expect(referenceKindDescription('symbol')).toBe('Code symbol')
    })

    it('prefers registry icons and falls back to kind icons with the requested size', () => {
        const referenceKinds: ReferenceKindConfig[] = [
            {
                kind: 'codeset',
                label: 'Codeset',
                icon: <span data-kind="custom-icon" />,
                fetch: async () => ({ items: [] }),
            },
        ]

        expect(renderToStaticMarkup(<>{referenceKindIcon(referenceKinds, 'codeset')}</>)).toContain(
            'data-kind="custom-icon"',
        )
        expect(renderToStaticMarkup(<>{referenceKindIcon(referenceKinds, 'file', 'h-3 w-3')}</>)).toContain(
            'h-3 w-3',
        )
    })

    it('resolves complete kind presentation from registry and shared fallbacks', () => {
        const referenceKinds: ReferenceKindConfig[] = [
            {
                kind: 'codeset',
                label: 'Codeset',
                icon: <span data-kind="custom-icon" />,
                fetch: async () => ({ items: [] }),
            },
        ]

        const codeset = referenceKindPresentation(referenceKinds, 'codeset')
        expect(codeset.kind).toBe('codeset')
        expect(codeset.label).toBe('Codeset')
        expect(codeset.description).toBe('Project context')
        expect(codeset.tone).toContain('sky')
        expect(renderToStaticMarkup(<>{codeset.icon}</>)).toContain('data-kind="custom-icon"')

        const file = referenceKindPresentation(referenceKinds, 'file', { iconClassName: 'h-3 w-3' })
        expect(file.label).toBe('file')
        expect(file.description).toBe('Repository file')
        expect(file.tone).toContain('slate')
        expect(renderToStaticMarkup(<>{file.icon}</>)).toContain('h-3 w-3')
    })

    it('centralises candidate subtitle priority', () => {
        expect(candidateSubtitle({ id: '1', name: 'with sub', meta: { sub: 'src/index.ts' } })).toBe(
            'src/index.ts',
        )
        expect(candidateSubtitle({ id: '2', name: 'with engine', meta: { engine: 'd2' } })).toBe('d2')
        expect(candidateSubtitle({ id: '3', name: 'with tags', meta: { tags: ['a', 'b', 'c', 'd'] } })).toBe(
            'a · b · c',
        )
        expect(candidateSubtitle({ id: '4', name: 'empty' })).toBeUndefined()
    })

    it('keeps chip tones and renderable diagram engine policy in one place', () => {
        expect(referenceKindTone('document')).toContain('emerald')
        expect(referenceKindTone('diagram_paradigm')).toContain('indigo')

        expect(isRenderableDiagramEngine('mermaid')).toBe(true)
        expect(isRenderableDiagramEngine('graphviz')).toBe(true)
        expect(isRenderableDiagramEngine('d2')).toBe(true)
        expect(isRenderableDiagramEngine('plantuml')).toBe(true)
        expect(isRenderableDiagramEngine('excalidraw')).toBe(false)
        expect(isRenderableDiagramEngine(null)).toBe(false)
    })
})
