import type { StudioNode } from './store'

export function compareStudioNodes(a: StudioNode, b: StudioNode): number {
  return (
    (a.kind === 'folder' ? 0 : 1) - (b.kind === 'folder' ? 0 : 1) ||
    a.sortOrder - b.sortOrder ||
    a.name.localeCompare(b.name)
  )
}

export function childrenOf(nodes: StudioNode[], parentId: string | null): StudioNode[] {
  return nodes.filter((node) => node.parentId === parentId).sort(compareStudioNodes)
}

export function isDescendantOf(nodes: StudioNode[], ancestorId: string, nodeId: string): boolean {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const visited = new Set<string>()
  let current = byId.get(nodeId)

  while (current?.parentId) {
    if (current.parentId === ancestorId) return true
    if (visited.has(current.parentId)) return false
    visited.add(current.parentId)
    current = byId.get(current.parentId)
  }

  return false
}

export function canMoveNode(nodes: StudioNode[], id: string, newParentId: string | null): boolean {
  const node = nodes.find((item) => item.id === id)
  if (!node || node.parentId === newParentId) return false
  if (newParentId == null) return true

  const target = nodes.find((item) => item.id === newParentId)
  if (!target || target.kind !== 'folder') return false
  if (target.id === id) return false

  return !isDescendantOf(nodes, id, target.id)
}

export function pathForNode(nodes: StudioNode[], id: string | null): string[] {
  if (!id) return []
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const path: string[] = []
  const visited = new Set<string>()
  let current = byId.get(id)

  while (current && !visited.has(current.id)) {
    path.unshift(current.name)
    visited.add(current.id)
    current = current.parentId ? byId.get(current.parentId) : undefined
  }

  return path
}

export function uniqueSiblingName(nodes: StudioNode[], parentId: string | null, baseName: string): string {
  const existing = new Set(childrenOf(nodes, parentId).map((node) => node.name))
  if (!existing.has(baseName)) return baseName

  for (let i = 2; i < 1000; i += 1) {
    const candidate = `${baseName} ${i}`
    if (!existing.has(candidate)) return candidate
  }

  return `${baseName} ${Date.now()}`
}
