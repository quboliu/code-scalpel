import type { ExplorerEdge, ExplorerNode } from './explorerStore'

// 画布内异常结构探测：孤立点（无任何边）+ 有向环（Tarjan SCC，规模>1 或自环）。
export function detectAnomalies(
    nodes: Record<string, ExplorerNode>,
    edges: Record<string, ExplorerEdge>,
): { isolated: string[]; cyclic: string[] } {
    const connected = new Set<string>()
    const adjacency = new Map<string, string[]>()
    for (const edge of Object.values(edges)) {
        connected.add(edge.source)
        connected.add(edge.target)
        const list = adjacency.get(edge.source) || []
        list.push(edge.target)
        adjacency.set(edge.source, list)
    }
    const isolated = Object.keys(nodes).filter((id) => !connected.has(id))

    // Tarjan SCC（迭代版，避免深图递归爆栈）。
    const index = new Map<string, number>()
    const low = new Map<string, number>()
    const onStack = new Set<string>()
    const stack: string[] = []
    const cyclic = new Set<string>()
    let counter = 0

    const selfLoops = new Set<string>()
    for (const edge of Object.values(edges)) {
        if (edge.source === edge.target) selfLoops.add(edge.source)
    }

    for (const start of Object.keys(nodes)) {
        if (index.has(start)) continue
        const work: Array<{ id: string; childIndex: number }> = [{ id: start, childIndex: 0 }]
        while (work.length > 0) {
            const frame = work[work.length - 1]
            const { id } = frame
            if (frame.childIndex === 0) {
                index.set(id, counter)
                low.set(id, counter)
                counter += 1
                stack.push(id)
                onStack.add(id)
            }
            const children = adjacency.get(id) || []
            let advanced = false
            while (frame.childIndex < children.length) {
                const child = children[frame.childIndex]
                frame.childIndex += 1
                if (!index.has(child)) {
                    work.push({ id: child, childIndex: 0 })
                    advanced = true
                    break
                }
                if (onStack.has(child)) {
                    low.set(id, Math.min(low.get(id)!, index.get(child)!))
                }
            }
            if (advanced) continue
            if (low.get(id) === index.get(id)) {
                const component: string[] = []
                while (true) {
                    const popped = stack.pop()!
                    onStack.delete(popped)
                    component.push(popped)
                    if (popped === id) break
                }
                if (component.length > 1) component.forEach((member) => cyclic.add(member))
            }
            work.pop()
            const parent = work[work.length - 1]
            if (parent) low.set(parent.id, Math.min(low.get(parent.id)!, low.get(id)!))
        }
    }
    selfLoops.forEach((id) => cyclic.add(id))
    return { isolated, cyclic: [...cyclic] }
}
