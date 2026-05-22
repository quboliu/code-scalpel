import { describe, it, expect } from 'vitest'
import { computeWorldLayout } from '@/app/(dashboard)/codesets/[id]/graph/_legacy/lib/worldLayout'
import type { KGNode, KGEdge } from '@/app/(dashboard)/codesets/[id]/graph/_legacy/lib/types'

/** 构造一个小型的 Package → File → Function 三层图 */
function makeSampleGraph(): { nodes: KGNode[]; edges: KGEdge[] } {
    const node = (id: string, type: string, label: string, pkg = 'p'): KGNode => ({
        id, type, label, displayLabel: label, package: pkg,
    })
    const nodes: KGNode[] = [
        node('pkgA', 'Package', 'alpha'),
        node('pkgB', 'Package', 'beta'),
        node('fileA1', 'File', 'alpha/a1.go'),
        node('fileA2', 'File', 'alpha/a2.go'),
        node('fileB1', 'File', 'beta/b1.go'),
        node('fnA1a', 'Function', 'alpha/a1.go:Foo'),
        node('fnA1b', 'Function', 'alpha/a1.go:Bar'),
        node('fnB1a', 'Method', 'beta/b1.go:Baz'),
    ]
    const edges: KGEdge[] = [
        { source: 'pkgA', target: 'fileA1', label: 'CONTAINS' },
        { source: 'pkgA', target: 'fileA2', label: 'CONTAINS' },
        { source: 'pkgB', target: 'fileB1', label: 'CONTAINS' },
        { source: 'fileA1', target: 'fnA1a', label: 'CONTAINS' },
        { source: 'fileA1', target: 'fnA1b', label: 'CONTAINS' },
        { source: 'fileB1', target: 'fnB1a', label: 'CONTAINS' },
        // 一条非 CONTAINS 边，不应影响布局嵌套
        { source: 'fnA1a', target: 'fnB1a', label: 'CALLS' },
    ]
    return { nodes, edges }
}

function rectContainsPoint(r: { x: number; y: number; w: number; h: number }, p: { x: number; y: number }) {
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
}

describe('computeWorldLayout', () => {
    it('assigns a world coordinate to every node', () => {
        const { nodes, edges } = makeSampleGraph()
        const layout = computeWorldLayout(nodes, edges)
        for (const n of nodes) {
            expect(layout.nodeWorld.has(n.id), `missing coord for ${n.id}`).toBe(true)
        }
    })

    it('is deterministic — same input yields identical coordinates', () => {
        const { nodes, edges } = makeSampleGraph()
        const a = computeWorldLayout(nodes, edges)
        const b = computeWorldLayout(nodes, edges)
        for (const n of nodes) {
            expect(b.nodeWorld.get(n.id)).toEqual(a.nodeWorld.get(n.id))
        }
        expect(b.bounds).toEqual(a.bounds)
    })

    it('is order-independent — shuffled input yields identical coordinates', () => {
        const { nodes, edges } = makeSampleGraph()
        const shuffledNodes = [...nodes].reverse()
        const shuffledEdges = [...edges].reverse()
        const a = computeWorldLayout(nodes, edges)
        const b = computeWorldLayout(shuffledNodes, shuffledEdges)
        for (const n of nodes) {
            expect(b.nodeWorld.get(n.id)).toEqual(a.nodeWorld.get(n.id))
        }
    })

    it('nests file regions inside their package regions', () => {
        const { nodes, edges } = makeSampleGraph()
        const layout = computeWorldLayout(nodes, edges)
        const pkgA = layout.packageRegions.get('pkgA')!
        expect(pkgA).toBeDefined()
        for (const fileId of ['fileA1', 'fileA2']) {
            const fr = layout.fileRegions.get(fileId)!
            expect(fr, `file region ${fileId}`).toBeDefined()
            // file region top-left and bottom-right both inside package region
            expect(rectContainsPoint(pkgA, { x: fr.x, y: fr.y })).toBe(true)
            expect(rectContainsPoint(pkgA, { x: fr.x + fr.w, y: fr.y + fr.h })).toBe(true)
        }
    })

    it('nests symbol coordinates inside their file regions', () => {
        const { nodes, edges } = makeSampleGraph()
        const layout = computeWorldLayout(nodes, edges)
        const fileA1 = layout.fileRegions.get('fileA1')!
        for (const fnId of ['fnA1a', 'fnA1b']) {
            const p = layout.nodeWorld.get(fnId)!
            expect(rectContainsPoint(fileA1, p), `symbol ${fnId} inside fileA1`).toBe(true)
        }
    })

    it('package regions do not overlap', () => {
        const { nodes, edges } = makeSampleGraph()
        const layout = computeWorldLayout(nodes, edges)
        const a = layout.packageRegions.get('pkgA')!
        const b = layout.packageRegions.get('pkgB')!
        const overlap =
            a.x < b.x + b.w && a.x + a.w > b.x &&
            a.y < b.y + b.h && a.y + a.h > b.y
        expect(overlap).toBe(false)
    })

    it('handles a graph with no Package nodes (fallback grid)', () => {
        const nodes: KGNode[] = [
            { id: 'x', type: 'Function', label: 'x', displayLabel: 'x', package: '?' },
            { id: 'y', type: 'Function', label: 'y', displayLabel: 'y', package: '?' },
        ]
        const layout = computeWorldLayout(nodes, [])
        expect(layout.nodeWorld.has('x')).toBe(true)
        expect(layout.nodeWorld.has('y')).toBe(true)
        expect(layout.bounds.w).toBeGreaterThan(0)
    })

    it('places orphan nodes (no CONTAINS parent) somewhere', () => {
        const { nodes, edges } = makeSampleGraph()
        const withOrphan: KGNode[] = [
            ...nodes,
            { id: 'orphan', type: 'Function', label: 'zzz-orphan', displayLabel: 'orphan', package: 'p' },
        ]
        const layout = computeWorldLayout(withOrphan, edges)
        expect(layout.nodeWorld.has('orphan')).toBe(true)
    })
})
