'use client'

import { useEffect, useRef, useState } from 'react'
import { ChangeEvent, DragEvent, KeyboardEvent, MouseEvent } from 'react'
import {
    ChevronDown,
    ChevronRight,
    Folder,
    FileText,
    Table2,
    FileImage,
    PencilRuler,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import type { SpaceNode } from '@/lib/api'
import { getParentPath, getSafeFileName, joinPathWithName } from '../../_lib/path'
import { SpaceTreeContextAction } from './SpaceTree'

interface SpaceTreeNodeProps {
    node: SpaceNode
    level: number
    expanded: boolean
    selectedPath: string
    onToggle: (path: string) => void
    onSelect: (path: string) => void
    isExpanded: (path: string) => boolean
    onContextMenu?: (path: string, action: SpaceTreeContextAction, value?: string) => void
    onMove?: (from: string, targetDir: string) => void
}

function getKind(node: SpaceNode) {
    if (node.file_kind && node.file_kind !== 'unknown') return node.file_kind
    const key = node.path.toLowerCase()
    if (key.endsWith('.md') || key.endsWith('.markdown')) return 'markdown'
    if (key.endsWith('.csv')) return 'csv'
    if (key.endsWith('.gv') || key.endsWith('.dot')) return 'graphviz'
    if (key.endsWith('.drawio')) return 'drawio'
    if (key.endsWith('.excalidraw')) return 'excalidraw'
    if (key.endsWith('.d2')) return 'd2'
    if (key.endsWith('.png') || key.endsWith('.jpg') || key.endsWith('.jpeg')) return 'image'
    if (key.endsWith('.svg')) return 'svg'
    return 'unknown'
}

function iconForKind(kind: string) {
    switch (kind) {
        case 'markdown':
            return FileText
        case 'csv':
            return Table2
        case 'graphviz':
        case 'drawio':
        case 'excalidraw':
        case 'd2':
            return PencilRuler
        case 'image':
        case 'svg':
            return FileImage
        default:
            return FileText
    }
}

export function SpaceTreeNode({
    node,
    level,
    expanded,
    selectedPath,
    onToggle,
    onSelect,
    isExpanded,
    onContextMenu,
    onMove,
}: SpaceTreeNodeProps) {
    const isDirectory = node.type === 'directory'
    const active = node.path === selectedPath
    const kind = getKind(node)
    const Icon = isDirectory ? Folder : iconForKind(kind)

    const [editing, setEditing] = useState(false)
    const [name, setName] = useState(node.name)
    const inputRef = useRef<HTMLInputElement>(null)
    const [menuOpen, setMenuOpen] = useState(false)

    useEffect(() => {
        setName(node.name)
    }, [node.name])

    useEffect(() => {
        if (editing) {
            inputRef.current?.focus()
            inputRef.current?.select()
        }
    }, [editing])

    const dispatchRename = () => {
        const next = getSafeFileName(name).trim()
        if (!next || next === node.name) {
            setEditing(false)
            setName(node.name)
            return
        }
        const parent = getParentPath(node.path)
        const toPath = joinPathWithName(parent, next)
        onContextMenu?.(node.path, 'rename', toPath)
        setEditing(false)
    }

    const handleKeydown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
            event.preventDefault()
            dispatchRename()
        }
        if (event.key === 'Escape') {
            setEditing(false)
            setName(node.name)
        }
    }

    const handleNameInput = (event: ChangeEvent<HTMLInputElement>) => {
        setName(event.target.value)
    }

    const confirmDelete = () => {
        if (!node) return
        const msg = node.type === 'directory' ? `确认删除目录「${node.name}」及子项？` : `确认删除「${node.name}」？`
        if (window.confirm(msg)) {
            onContextMenu?.(node.path, 'delete')
        }
    }

    const openMenuAtContext = (event: MouseEvent<HTMLDivElement>) => {
        event.preventDefault()
        setMenuOpen(true)
    }

    const handleDragStart = (event: DragEvent<HTMLDivElement>) => {
        event.dataTransfer.setData('text/plain', node.path)
    }

    const handleDrop = (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault()
        const from = event.dataTransfer.getData('text/plain')
        if (!from || from === node.path) return
        onMove?.(from, node.path)
    }

    return (
        <div>
            <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
                {/*
                 * 行 div 不再作为 DropdownMenuTrigger —— Radix 会拦截左键 click
                 * 用于开菜单，造成"点文件 → 弹菜单而不是切换文件"。
                 * 改为：左键由 onClick 自己处理（toggle 目录 / select 文件），
                 * 右键由 onContextMenu 显式 setMenuOpen(true)，
                 * `⋯` 按钮（hover 显示）作为唯一的 DropdownMenuTrigger，
                 * 菜单 anchor 从按钮弹出（DropdownMenuContent align="end"）。
                 */}
                <div
                    className={cn(
                        'group flex cursor-default items-center rounded py-1 pr-2 text-sm',
                        active
                            ? 'bg-muted text-foreground border-l-2 border-primary'
                            : 'text-foreground hover:bg-muted/50',
                    )}
                    style={{ paddingLeft: `${8 + level * 16}px` }}
                    onContextMenu={openMenuAtContext}
                    draggable={!isDirectory}
                    onDragStart={isDirectory ? undefined : handleDragStart}
                    onDragOver={isDirectory ? (event) => event.preventDefault() : undefined}
                    onDrop={isDirectory ? handleDrop : undefined}
                    onClick={() => {
                        if (isDirectory) {
                            onToggle(node.path)
                            return
                        }
                        onSelect(node.path)
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' && !isDirectory) onSelect(node.path)
                        if (event.key === 'F2') {
                            event.preventDefault()
                            setEditing(true)
                        }
                        if (event.key === 'ArrowRight' && isDirectory && !expanded) {
                            onToggle(node.path)
                        }
                        if (event.key === 'ArrowLeft' && isDirectory && expanded) {
                            onToggle(node.path)
                        }
                    }}
                    role="treeitem"
                    tabIndex={0}
                >
                    <span className="inline-flex w-4 justify-center">
                        {isDirectory && (expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />)}
                    </span>
                    <Icon className="mr-1 h-4 w-4" />
                    {editing ? (
                        <Input
                            ref={inputRef}
                            value={name}
                            onChange={handleNameInput}
                            onBlur={dispatchRename}
                            onKeyDown={handleKeydown}
                            onClick={(event) => event.stopPropagation()}
                            className="h-7 border-2 border-primary px-2 py-1 text-sm focus-visible:ring-0"
                        />
                    ) : (
                        <span className="flex-1 truncate">{node.name}</span>
                    )}
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            aria-label="文件操作菜单"
                            className="ml-auto rounded px-1 text-muted-foreground opacity-0 hover:bg-muted hover:text-foreground focus:opacity-100 group-hover:opacity-100"
                            onClick={(event) => event.stopPropagation()}
                            tabIndex={-1}
                        >
                            ⋯
                        </button>
                    </DropdownMenuTrigger>
                </div>

                <DropdownMenuContent className="w-48" align="end">
                    <DropdownMenuItem
                        onSelect={() => {
                            setEditing(true)
                            setMenuOpen(false)
                        }}
                    >
                        重命名
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        onSelect={() => {
                            setMenuOpen(false)
                            confirmDelete()
                        }}
                    >
                        删除
                    </DropdownMenuItem>
                    {isDirectory ? (
                        <>
                            <DropdownMenuItem
                                onSelect={() => {
                                    setMenuOpen(false)
                                    onContextMenu?.(node.path, 'create-file')
                                }}
                            >
                                在此目录新建文件
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onSelect={() => {
                                    setMenuOpen(false)
                                    onContextMenu?.(node.path, 'create-directory')
                                }}
                            >
                                在此目录新建目录
                            </DropdownMenuItem>
                        </>
                    ) : null}
                </DropdownMenuContent>
            </DropdownMenu>

                {isDirectory && expanded
                    ? node.children?.map((child) => (
                          <SpaceTreeNode
                              key={child.path || child.name}
                              node={child}
                              level={level + 1}
                              expanded={isExpanded(child.path)}
                              selectedPath={selectedPath}
                              onToggle={onToggle}
                              onSelect={onSelect}
                              onContextMenu={onContextMenu}
                              onMove={onMove}
                              isExpanded={isExpanded}
                          />
                      ))
                : null}
        </div>
    )
}
