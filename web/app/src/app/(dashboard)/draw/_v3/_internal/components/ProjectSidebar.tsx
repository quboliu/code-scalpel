'use client'

import { FilePlus, Folder, MoreVertical, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { DrawProject } from '../lib/persistence'
import { ENGINE_REGISTRY, type RegisteredEngineId } from '../lib/engines/registry'

interface Props {
    projects: DrawProject[]
    activeId: string | null
    currentEngine: RegisteredEngineId
    currentSource: string
    onSelect: (id: string) => void
    onCreate: (name: string, engine: RegisteredEngineId, source: string) => void
    onDelete: (id: string) => void
    onRename: (id: string, name: string) => void
}

export function ProjectSidebar({
    projects,
    activeId,
    currentEngine,
    currentSource,
    onSelect,
    onCreate,
    onDelete,
    onRename,
}: Props) {
    const [renamingId, setRenamingId] = useState<string | null>(null)
    const [renameValue, setRenameValue] = useState('')

    function handleCreate() {
        const name = `Untitled ${new Date().toLocaleString('zh-CN', { hour12: false })}`
        onCreate(name, currentEngine, currentSource)
    }

    return (
        <div className="flex h-full flex-col bg-muted/30">
            <div className="flex items-center justify-between border-b border-border px-3 py-2 text-xs text-muted-foreground">
                <span>项目 ({projects.length})</span>
                <Button size="sm" variant="ghost" className="h-7 px-2" onClick={handleCreate} title="新建项目">
                    <FilePlus className="h-3.5 w-3.5" />
                </Button>
            </div>

            <div className="flex-1 overflow-auto">
                {projects.length === 0 && (
                    <div className="p-3 text-xs text-muted-foreground">
                        还没有项目。点 + 新建一个，编辑时会自动保存。
                    </div>
                )}
                {projects.map((p) => {
                    const adapter = ENGINE_REGISTRY[p.engine as RegisteredEngineId]
                    const Icon = adapter?.icon ?? Folder
                    const isActive = p.id === activeId
                    return (
                        <div
                            key={p.id}
                            className={cn(
                                'group flex items-start gap-2 border-b border-border/50 px-3 py-2 text-xs',
                                isActive ? 'bg-primary/10' : 'hover:bg-muted/60',
                                'cursor-pointer',
                            )}
                            onClick={() => onSelect(p.id)}
                        >
                            <Icon className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
                            <div className="flex-1 overflow-hidden">
                                {renamingId === p.id ? (
                                    <input
                                        autoFocus
                                        value={renameValue}
                                        onChange={(e) => setRenameValue(e.target.value)}
                                        onBlur={() => {
                                            if (renameValue.trim()) onRename(p.id, renameValue.trim())
                                            setRenamingId(null)
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                if (renameValue.trim()) onRename(p.id, renameValue.trim())
                                                setRenamingId(null)
                                            }
                                            if (e.key === 'Escape') setRenamingId(null)
                                        }}
                                        className="w-full rounded border border-border bg-background px-1 py-0.5 text-xs"
                                        onClick={(e) => e.stopPropagation()}
                                    />
                                ) : (
                                    <div
                                        className="truncate font-medium"
                                        onDoubleClick={(e) => {
                                            e.stopPropagation()
                                            setRenamingId(p.id)
                                            setRenameValue(p.name)
                                        }}
                                    >
                                        {p.name}
                                    </div>
                                )}
                                <div className="text-[10px] text-muted-foreground">
                                    {adapter?.name ?? p.engine} ·{' '}
                                    {new Date(p.updatedAt).toLocaleString('zh-CN', { hour12: false })}
                                </div>
                            </div>
                            <button
                                className="hidden h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive group-hover:flex"
                                onClick={(e) => {
                                    e.stopPropagation()
                                    if (confirm(`删除项目 "${p.name}"？`)) onDelete(p.id)
                                }}
                                title="删除"
                            >
                                <Trash2 className="h-3 w-3" />
                            </button>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}
