'use client'

import { useQuery } from '@tanstack/react-query'
import { FolderTree } from 'lucide-react'

import { api } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'

import { ProfilePaneHeader } from './ProfilePaneChrome'
import { ProfileSourceTreeNode } from './ProfileSourceTreeNode'
import { sortFileNodes, type SourcePreviewTarget } from './profile-source-utils'

export function ProfileSourceRail({
    projectId,
    onOpenFile,
    onCollapse,
}: {
    projectId: string
    onOpenFile: (target: SourcePreviewTarget) => void
    onCollapse: () => void
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const { data: treeData, isLoading, error } = useQuery({
        queryKey: ['file-tree', projectId],
        queryFn: () => api.files.tree(projectId),
        staleTime: 10 * 60 * 1000,
    })

    return (
        <aside className="hidden min-h-0 overflow-hidden border-l border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] lg:flex lg:flex-col">
            <ProfilePaneHeader
                icon={FolderTree}
                title={zh ? '源码文件' : 'Source files'}
                meta={treeData ? `${treeData.total_files}F` : undefined}
                side="right"
                onCollapse={onCollapse}
            />
            <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {isLoading ? (
                    <div className="space-y-2 px-3 py-3">
                        {Array.from({ length: 12 }).map((_, index) => <Skeleton key={index} className="h-5 rounded-md" />)}
                    </div>
                ) : error ? (
                    <p className="px-3 py-4 text-[13px] leading-5 text-red-500">{zh ? '源码树加载失败。' : 'Failed to load source tree.'}</p>
                ) : treeData?.root ? (
                    sortFileNodes(treeData.root.children).map((node) => (
                        <ProfileSourceTreeNode key={`${node.type}:${node.path}`} node={node} depth={0} onOpenFile={onOpenFile} />
                    ))
                ) : (
                    <p className="px-3 py-4 text-[12px] leading-5 text-[var(--fb-text-muted)]">{zh ? '暂无源码树。' : 'No source tree.'}</p>
                )}
            </nav>
        </aside>
    )
}
