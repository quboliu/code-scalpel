'use client'

import { FileText, Folder, Table2, FileImage, PencilRuler, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type TabItem = {
    id: string
    name: string
    path: string
    dirty?: boolean
}

interface TabsStateLike {
    tabs: TabItem[]
    active: string
    open: (input: { path: string; name?: string }) => void
    close: (path: string) => void
    setActive: (path: string) => void
}

interface SpaceTabsProps {
    tabsState: TabsStateLike
}

function inferKind(path: string): string {
    const value = path.toLowerCase()
    if (value.endsWith('.md') || value.endsWith('.markdown')) return 'markdown'
    if (value.endsWith('.csv')) return 'csv'
    if (value.endsWith('.gv') || value.endsWith('.dot')) return 'graphviz'
    if (value.endsWith('.drawio')) return 'drawio'
    if (value.endsWith('.excalidraw')) return 'excalidraw'
    if (value.endsWith('.d2')) return 'd2'
    if (value.endsWith('.png') || value.endsWith('.jpg') || value.endsWith('.jpeg') || value.endsWith('.webp') || value.endsWith('.gif'))
        return 'image'
    if (value.endsWith('.svg')) return 'svg'
    return 'unknown'
}

function iconByKind(kind: string) {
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

export function SpaceTabs({ tabsState }: SpaceTabsProps) {
    return (
        <div className="flex min-h-10 items-stretch overflow-x-auto border-b border-border bg-background">
            {tabsState.tabs.length > 0 ? (
                tabsState.tabs.map((tab) => {
                    const KindIcon = iconByKind(inferKind(tab.path))
                    const active = tab.path === tabsState.active

                    return (
                        <div
                            key={tab.id}
                            className={cn(
                                'group flex shrink-0 items-center gap-1 border-b-2 border-transparent px-3 py-2',
                                active ? 'border-b-2 border-primary bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/50',
                            )}
                            onClick={() => {
                                tabsState.setActive(tab.path)
                            }}
                        >
                            <KindIcon className="h-4 w-4" />
                            <span className="max-w-[12rem] truncate text-sm">{tab.name}</span>
                            {tab.dirty ? <span className="h-2 w-2 rounded-full bg-yellow-400" /> : null}
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-5 w-5 text-muted-foreground"
                                onClick={(event) => {
                                    event.stopPropagation()
                                    tabsState.close(tab.path)
                                }}
                            >
                                <X className="h-3.5 w-3.5" />
                            </Button>
                        </div>
                    )
                })
            ) : (
                <div className="flex h-full w-full items-center px-3 text-xs text-muted-foreground">未打开文件</div>
            )}
        </div>
    )
}
