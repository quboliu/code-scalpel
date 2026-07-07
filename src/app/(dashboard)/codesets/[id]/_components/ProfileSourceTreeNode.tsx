'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'

import type { FileNode } from '@/lib/api'
import { FileIcon } from '@/components/file-browser'

import { sortFileNodes, type SourcePreviewTarget } from './profile-source-utils'

export function ProfileSourceTreeNode({ node, depth, onOpenFile }: { node: FileNode; depth: number; onOpenFile: (target: SourcePreviewTarget) => void }) {
    const [expanded, setExpanded] = useState(depth < 2)
    const paddingLeft = depth * 16 + 8
    if (node.type === 'dir') {
        return (
            <div>
                <button
                    type="button"
                    className="flex w-full items-center gap-1.5 py-[3px] text-left text-[13px] leading-[22px] text-[var(--fb-text)] transition-colors outline-none hover:bg-[var(--fb-bg-hover)]"
                    style={{ paddingLeft }}
                    onClick={() => setExpanded((current) => !current)}
                >
                    {expanded ? <ChevronDown className="h-4 w-4 shrink-0 opacity-70" /> : <ChevronRight className="h-4 w-4 shrink-0 opacity-70" />}
                    <FileIcon name={node.name} isDir isOpen={expanded} className="h-4 w-4 shrink-0" />
                    <span className="truncate">{node.name || '/'}</span>
                </button>
                {expanded ? (
                    <div>
                        {sortFileNodes(node.children).map((child) => (
                            <ProfileSourceTreeNode key={`${child.type}:${child.path}`} node={child} depth={depth + 1} onOpenFile={onOpenFile} />
                        ))}
                    </div>
                ) : null}
            </div>
        )
    }

    return (
        <button
            type="button"
            className="flex w-full items-center gap-1.5 py-[3px] text-left text-[13px] leading-[22px] text-[var(--fb-text)] transition-colors outline-none hover:bg-[var(--fb-bg-hover)]"
            style={{ paddingLeft }}
            title={node.path}
            onClick={() => onOpenFile({ path: node.path })}
        >
            <span className="w-4 shrink-0" />
            <FileIcon name={node.name} className="h-4 w-4 shrink-0" />
            <span className="truncate">{node.name}</span>
        </button>
    )
}
