import type { FileNode, FileGraphResponse, FileGraphNode as FGNode, FileGraphEdge as FGEdge } from '@/lib/api'

export type { FileNode, FileGraphResponse, FGNode, FGEdge }

export type CodeTheme = 'dark' | 'light'
export type ViewMode = 'code' | 'analysis'
export type SidebarView = 'explorer' | 'search' | 'outline'

export interface Tab {
    id: string
    path: string
    name: string
    isPreview: boolean
}

export interface FlatTreeNode {
    node: FileNode
    depth: number
    isExpanded: boolean
    isDir: boolean
}
