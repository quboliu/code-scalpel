import { describe, expect, it } from 'vitest'

import type { StudioNode } from './store'
import { canMoveNode, pathForNode, uniqueSiblingName } from './tree'

const nodes: StudioNode[] = [
  { id: 'root-folder', parentId: null, kind: 'folder', name: 'Root', updatedAt: '', sortOrder: 0 },
  { id: 'child-folder', parentId: 'root-folder', kind: 'folder', name: 'Child', updatedAt: '', sortOrder: 0 },
  { id: 'leaf', parentId: 'child-folder', kind: 'document', name: 'Note', refId: 'leaf', updatedAt: '', sortOrder: 0 },
  { id: 'peer', parentId: null, kind: 'folder', name: 'Peer', updatedAt: '', sortOrder: 1 },
]

describe('studio tree helpers', () => {
  it('rejects moving a folder into itself or its descendants', () => {
    expect(canMoveNode(nodes, 'root-folder', 'root-folder')).toBe(false)
    expect(canMoveNode(nodes, 'root-folder', 'child-folder')).toBe(false)
  })

  it('ignores moves that keep the same parent and allows valid moves', () => {
    expect(canMoveNode(nodes, 'leaf', 'child-folder')).toBe(false)
    expect(canMoveNode(nodes, 'leaf', 'peer')).toBe(true)
    expect(canMoveNode(nodes, 'leaf', null)).toBe(true)
  })

  it('builds a readable path for selected nodes', () => {
    expect(pathForNode(nodes, 'leaf')).toEqual(['Root', 'Child', 'Note'])
  })

  it('chooses a conflict-free sibling name', () => {
    expect(uniqueSiblingName(nodes, null, 'Peer')).toBe('Peer 2')
    expect(uniqueSiblingName(nodes, 'child-folder', '未命名文档')).toBe('未命名文档')
  })
})
