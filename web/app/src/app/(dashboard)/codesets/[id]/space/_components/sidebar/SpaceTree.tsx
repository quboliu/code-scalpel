'use client'

import { useEffect, useState } from 'react'
import { SpaceNode } from '@/lib/api'
import { SpaceTreeNode } from './SpaceTreeNode'

export type SpaceTreeContextAction = 'rename' | 'delete' | 'create-file' | 'create-directory'

interface SpaceTreeProps {
    root: SpaceNode
    selectedPath: string
    onSelect: (path: string) => void
    onContextMenu?: (path: string, action: SpaceTreeContextAction, value?: string) => void
    onMove?: (from: string, targetDir: string) => void
}

function buildExpanded(root: SpaceNode): Set<string> {
    const opened = new Set<string>()

    const walk = (node: SpaceNode) => {
        if (node.type === 'directory') {
            opened.add(node.path)
            node.children?.forEach((child) => walk(child))
        }
    }

    walk(root)
    return opened
}

export function SpaceTree({ root, selectedPath, onSelect, onContextMenu, onMove }: SpaceTreeProps) {
    const [expandedSet, setExpandedSet] = useState<Set<string>>(() => buildExpanded(root))

    useEffect(() => {
        setExpandedSet(buildExpanded(root))
    }, [root])

    const toggle = (path: string) => {
        setExpandedSet((prev) => {
            const next = new Set(prev)
            if (next.has(path)) {
                next.delete(path)
            } else {
                next.add(path)
            }
            return next
        })
    }

    return (
        <div className="px-1 py-2">
            {root.children?.map((node) => (
                <SpaceTreeNode
                    key={node.path || node.name}
                    node={node}
                    level={0}
                    expanded={expandedSet.has(node.path)}
                    selectedPath={selectedPath}
                    onToggle={toggle}
                    onSelect={onSelect}
                    onContextMenu={onContextMenu}
                    onMove={onMove}
                    isExpanded={(path) => expandedSet.has(path)}
                />
            ))}
        </div>
    )
}
