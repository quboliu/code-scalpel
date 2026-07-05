import { beforeEach, describe, expect, it } from 'vitest'

import { CYPHER_TEMPLATES, renderTemplate } from '@/app/(dashboard)/codesets/[id]/graph/explorer/lib/cypherTemplates'
import { detectAnomalies } from '@/app/(dashboard)/codesets/[id]/graph/explorer/lib/graphAlgos'
import { edgeId, entityNodeFromApi, nodeMatchesPropFilters, useExplorerStore } from '@/app/(dashboard)/codesets/[id]/graph/explorer/lib/explorerStore'
import { parseExplorerURL } from '@/app/(dashboard)/codesets/[id]/graph/explorer/lib/urlState'

function node(id: string) {
    return entityNodeFromApi({ id, type: 'Function', name: id })
}

describe('explorerStore', () => {
    beforeEach(() => {
        useExplorerStore.setState({ mode: 'explore', nodes: {}, edges: {}, selectedId: null, past: [], future: [], typeOff: {}, overlayKind: 'none', overlayData: {} })
    })

    it('addEntities 合并去重且边只在两端都在场时落地', () => {
        const store = useExplorerStore.getState()
        store.addEntities([{ id: 'a', type: 'Function', name: 'a' }], [])
        store.addEntities(
            [{ id: 'a', type: 'Function', name: 'a-dup' }, { id: 'b', type: 'Method', name: 'b' }],
            [
                { source: 'a', target: 'b', type: 'CALLS' },
                { source: 'a', target: 'ghost', type: 'CALLS' },
            ],
        )
        const state = useExplorerStore.getState()
        expect(Object.keys(state.nodes)).toHaveLength(2)
        expect(state.nodes.a.label).toBe('a') // 去重保留首次
        expect(Object.keys(state.edges)).toHaveLength(1)
    })

    it('undo/redo 往返画布状态', () => {
        const store = useExplorerStore.getState()
        store.addEntities([{ id: 'a', type: 'Function', name: 'a' }], [])
        store.addEntities([{ id: 'b', type: 'Function', name: 'b' }], [])
        useExplorerStore.getState().undo()
        expect(Object.keys(useExplorerStore.getState().nodes)).toEqual(['a'])
        useExplorerStore.getState().redo()
        expect(Object.keys(useExplorerStore.getState().nodes).sort()).toEqual(['a', 'b'])
    })

    it('removeNodes 连带删除关联边', () => {
        const store = useExplorerStore.getState()
        store.addEntities(
            [{ id: 'a', type: 'Function', name: 'a' }, { id: 'b', type: 'Function', name: 'b' }],
            [{ source: 'a', target: 'b', type: 'CALLS' }],
        )
        useExplorerStore.getState().removeNodes(['b'])
        const state = useExplorerStore.getState()
        expect(Object.keys(state.nodes)).toEqual(['a'])
        expect(Object.keys(state.edges)).toHaveLength(0)
    })
})

describe('detectAnomalies', () => {
    it('识别孤立点与有向环（含自环）', () => {
        const nodes = Object.fromEntries(['a', 'b', 'c', 'lonely', 'self'].map((id) => [id, node(id)]))
        const mkEdge = (source: string, target: string) => {
            const id = edgeId({ source, target, type: 'CALLS' })
            return [id, { id, source, target, type: 'CALLS' }] as const
        }
        const edges = Object.fromEntries([mkEdge('a', 'b'), mkEdge('b', 'c'), mkEdge('c', 'a'), mkEdge('self', 'self')])
        const { isolated, cyclic } = detectAnomalies(nodes, edges)
        expect(isolated).toEqual(['lonely'])
        expect(cyclic.sort()).toEqual(['a', 'b', 'c', 'self'])
    })
})

describe('renderTemplate', () => {
    it('数字原样、字符串加引号并转义', () => {
        const template = CYPHER_TEMPLATES.find((item) => item.key === 'callchain')!
        const cypher = renderTemplate(template, { name: "O'Neil", depth: '3' })
        expect(cypher).toContain("f.name = 'O\\'Neil'")
        expect(cypher).toContain('*1..3]')
        expect(cypher).toContain('$projectId') // 后端注入参数保留
    })
})

describe('parseExplorerURL', () => {
    it('校验 depth 范围与 overlay 枚举', () => {
        const state = parseExplorerURL(new URLSearchParams('seed=4:x:1&depth=2&overlay=complexity'))
        expect(state).toEqual({ seed: '4:x:1', depth: 2, overlay: 'complexity' })
        const bad = parseExplorerURL(new URLSearchParams('depth=99&overlay=hack'))
        expect(bad).toEqual({})
    })
})

describe('nodeMatchesPropFilters', () => {
    const complexNode = entityNodeFromApi({ id: 'x', type: 'Function', name: 'Handle', properties: { complexity: 12, file: 'pkg/api/handler.go' } })
    it('数值比较与文本 contains（AND 组合）', () => {
        expect(nodeMatchesPropFilters(complexNode, [{ field: 'complexity', op: '>', value: '10' }])).toBe(true)
        expect(nodeMatchesPropFilters(complexNode, [{ field: 'complexity', op: '<', value: '10' }])).toBe(false)
        expect(nodeMatchesPropFilters(complexNode, [
            { field: 'complexity', op: '>=', value: '12' },
            { field: 'file', op: 'contains', value: 'api' },
        ])).toBe(true)
        expect(nodeMatchesPropFilters(complexNode, [{ field: 'name', op: 'contains', value: 'handle' }])).toBe(true)
        expect(nodeMatchesPropFilters(complexNode, [{ field: 'name', op: 'contains', value: 'zzz' }])).toBe(false)
    })
    it('缺字段的数值比较不命中', () => {
        const bare = entityNodeFromApi({ id: 'y', type: 'Function', name: 'y' })
        expect(nodeMatchesPropFilters(bare, [{ field: 'complexity', op: '>', value: '1' }])).toBe(false)
    })
})
