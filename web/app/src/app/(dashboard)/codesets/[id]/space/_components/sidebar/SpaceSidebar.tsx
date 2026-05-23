'use client'

import { ChangeEvent, useRef } from 'react'
import { Folder, FolderPlus, Plus, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SpaceTree, type SpaceTreeContextAction } from './SpaceTree'
import type { SpaceNode } from '@/lib/api'
import { getParentPath } from '../../_lib/path'

interface SpaceSidebarProps {
    projectId: string
    treeData: SpaceNode | undefined
    selectedPath: string
    onSelect: (path: string) => void
    onCreateFile: (parentPath: string, name?: string) => Promise<void> | void
    onMkdir: (parentPath: string, name?: string) => Promise<void> | void
    onUpload: (file: File, parentPath?: string) => Promise<void> | void
    onRename: (path: string, newPath: string) => void
    onDelete: (path: string, node: SpaceNode) => void
    onContextMenu?: (path: string, action: SpaceTreeContextAction, value?: string, node?: SpaceNode) => void
    onMove?: (from: string, targetDir: string) => void
    busy?: boolean
}

export function SpaceSidebar({
    treeData,
    selectedPath,
    onSelect,
    onCreateFile,
    onMkdir,
    onUpload,
    onRename,
    onDelete,
    onContextMenu,
    onMove,
    busy = false,
}: SpaceSidebarProps) {
    const fileInputRef = useRef<HTMLInputElement>(null)

    const activeParentPath = selectedPath ? getParentPath(selectedPath) : ''

    const triggerUpload = () => {
        if (busy) return
        fileInputRef.current?.click()
    }

    const handleUpload = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        if (!file) return
        onUpload(file, activeParentPath)
        event.target.value = ''
    }

    return (
        <div className="flex h-full min-h-0 flex-col">
            <header className="flex shrink-0 items-center justify-between border-b border-border px-3 py-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Folder className="h-4 w-4 text-primary" />
                    <span>Space</span>
                </div>
                <div className="flex items-center gap-1">
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        title="上传"
                        disabled={busy}
                        onClick={triggerUpload}
                    >
                        <Upload className="h-4 w-4" />
                    </Button>
                    <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        accept=".md,.markdown,.csv,.dot,.gv,.svg,.png,.jpg,.jpeg,.drawio,.excalidraw,.d2"
                        onChange={handleUpload}
                    />
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        title="新建文件"
                        disabled={busy}
                        onClick={() => {
                            void onCreateFile(activeParentPath)
                        }}
                    >
                        <Plus className="h-4 w-4" />
                    </Button>
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        title="新建目录"
                        disabled={busy}
                        onClick={() => {
                            void onMkdir(activeParentPath)
                        }}
                    >
                        <FolderPlus className="h-4 w-4" />
                    </Button>
                </div>
            </header>

            <div className="min-h-0 flex-1 overflow-auto">
                {treeData ? (
                    <SpaceTree
                        root={treeData}
                        selectedPath={selectedPath}
                        onSelect={onSelect}
                        onContextMenu={(path, action, value) => {
                            const targetNode = findNodeByPath(treeData, path)
                            if (!targetNode) return

                            if (action === 'rename' && value) {
                                onRename(path, value)
                                return
                            }

                            if (action === 'delete') {
                                onDelete(path, targetNode)
                                return
                            }

                            onContextMenu?.(path, action, value, targetNode)
                        }}
                        onMove={onMove}
                    />
                ) : null}
            </div>
        </div>
    )
}

function findNodeByPath(root: SpaceNode, targetPath: string): SpaceNode | undefined {
    if (root.path === targetPath) return root

    for (const child of root.children ?? []) {
        const found = findNodeByPath(child, targetPath)
        if (found) {
            return found
        }
    }

    return undefined
}
