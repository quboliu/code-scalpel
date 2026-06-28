'use client'

import { FolderGit2, Globe2, LayoutDashboard, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SpaceFileKind } from '../../_lib/file-kind'
import { EditorPaddingControl } from './EditorPaddingControl'

export type MarkdownMode = 'split' | 'live' | 'read'
export type CsvMode = 'text' | 'grid'

type SpaceMode = MarkdownMode | CsvMode

interface SpaceToolbarProps {
    path: string
    fileKind: SpaceFileKind
    dirty: boolean
    saving: boolean
    mode: SpaceMode
    onSave: () => void
    onModeChange: (mode: SpaceMode) => void
    outlineOpen: boolean
    onToggleOutline: () => void
    collabEnabled?: boolean
    collabStatus?: 'idle' | 'connecting' | 'connected' | 'error' | 'disabled'
    onToggleCollab?: () => void
    // task 202605242300-space-editor-padding-control: optional padding tweaker.
    // Only rendered when `showPadding` is true (markdown files) — for CSV /
    // Diagram the Monaco editor has its own padding model and the control
    // would be misleading.
    paddingX?: number
    onPaddingXChange?: (next: number) => void
    showPadding?: boolean
    paddingDefault?: number
    qaOpen?: boolean
    onAsk?: () => void
    onOpenGraph?: () => void
    onOpenMap?: () => void
    onOpenCard?: () => void
}

function buildBreadcrumb(path: string) {
    const parts = path.split('/').filter(Boolean)
    return parts.length ? parts : ['未选择文件']
}

function SaveStatus({ dirty, saving }: { dirty: boolean; saving: boolean }) {
    if (saving) {
        return <span className="text-xs text-muted-foreground">保存中…</span>
    }
    if (dirty) {
        return (
            <span className="inline-flex items-center gap-1 text-xs text-foreground">
                <span className="h-2 w-2 rounded-full bg-yellow-400" />
                未保存
            </span>
        )
    }
    return <span className="text-xs text-muted-foreground">已保存</span>
}

function renderModeSwitcher(fileKind: SpaceFileKind, mode: SpaceMode, onModeChange: (mode: SpaceMode) => void) {
    if (fileKind === 'markdown') {
        const markdownModes: Array<{ mode: MarkdownMode; label: string }> = [
            { mode: 'split', label: '双栏' },
            { mode: 'live', label: 'Live' },
            { mode: 'read', label: '阅读' },
        ]

        return (
            <div className="inline-flex rounded border border-border">
                {markdownModes.map(({ mode: nextMode, label }) => {
                    const active = mode === nextMode
                    return (
                        <Button
                            key={nextMode}
                            type="button"
                            size="sm"
                            variant={active ? 'secondary' : 'ghost'}
                            onClick={() => onModeChange(nextMode)}
                            className="h-7 rounded-none border-0 px-2"
                        >
                            {label}
                        </Button>
                    )
                })}
            </div>
        )
    }

    if (fileKind === 'csv') {
        const csvModes: Array<{ mode: CsvMode; label: string }> = [
            { mode: 'text', label: '文本' },
            { mode: 'grid', label: '表格' },
        ]

        return (
            <div className="inline-flex rounded border border-border">
                {csvModes.map(({ mode: nextMode, label }) => {
                    const active = mode === nextMode
                    return (
                        <Button
                            key={nextMode}
                            type="button"
                            size="sm"
                            variant={active ? 'secondary' : 'ghost'}
                            onClick={() => onModeChange(nextMode)}
                            className="h-7 rounded-none border-0 px-2"
                        >
                            {label}
                        </Button>
                    )
                })}
            </div>
        )
    }

    return null
}

export function SpaceToolbar({
    path,
    fileKind,
    dirty,
    saving,
    mode,
    onSave,
    onModeChange,
    outlineOpen,
    onToggleOutline,
    collabEnabled,
    collabStatus,
    onToggleCollab,
    paddingX,
    onPaddingXChange,
    showPadding,
    paddingDefault,
    qaOpen,
    onAsk,
    onOpenGraph,
    onOpenMap,
    onOpenCard,
}: SpaceToolbarProps) {
    const parts = buildBreadcrumb(path)
    const showCollabToggle = fileKind === 'markdown' && onToggleCollab
    const showPaddingControl = showPadding && typeof paddingX === 'number' && onPaddingXChange

    return (
        <div className="flex h-10 items-center justify-between border-b border-border bg-background px-3">
            <div className="min-w-0 truncate text-xs text-muted-foreground md:text-sm">
                {parts.map((item, index) => (
                    <span key={`${item}-${index}`}>
                        {index > 0 ? ' / ' : ''}
                        {item}
                    </span>
                ))}
            </div>
            <div>{renderModeSwitcher(fileKind, mode, onModeChange)}</div>
            <div className="flex items-center gap-2">
                <div className="hidden items-center gap-1 lg:flex">
                    {onOpenGraph ? (
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={onOpenGraph}
                            className="h-7 gap-1 rounded-lg border-border bg-background px-2 text-[11px]"
                        >
                            <FolderGit2 className="h-3.5 w-3.5" />
                            graph
                        </Button>
                    ) : null}
                    {onOpenMap ? (
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={onOpenMap}
                            className="h-7 gap-1 rounded-lg border-border bg-background px-2 text-[11px]"
                        >
                            <Globe2 className="h-3.5 w-3.5" />
                            map
                        </Button>
                    ) : null}
                    {onOpenCard ? (
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={onOpenCard}
                            className="h-7 gap-1 rounded-lg border-border bg-background px-2 text-[11px]"
                        >
                            <LayoutDashboard className="h-3.5 w-3.5" />
                            card
                        </Button>
                    ) : null}
                    {onAsk ? (
                        <Button
                            type="button"
                            size="sm"
                            variant={qaOpen ? 'secondary' : 'primary'}
                            onClick={onAsk}
                            className="h-7 gap-1 rounded-lg px-2 text-[11px]"
                        >
                            <MessageSquare className="h-3.5 w-3.5" />
                            QA
                        </Button>
                    ) : null}
                </div>
                {showPaddingControl ? (
                    <EditorPaddingControl
                        value={paddingX!}
                        onChange={onPaddingXChange!}
                        defaultValue={paddingDefault}
                    />
                ) : null}
                {showCollabToggle ? (
                    <Button
                        type="button"
                        size="sm"
                        variant={collabEnabled ? 'secondary' : 'ghost'}
                        onClick={onToggleCollab}
                        className="h-7 px-2"
                        title={collabStatus && collabStatus !== 'disabled' ? `协作状态: ${collabStatus}` : undefined}
                    >
                        协作模式: {collabEnabled ? 'ON' : 'OFF'}
                    </Button>
                ) : null}
                <SaveStatus dirty={dirty} saving={saving} />
                <Button
                    type="button"
                    size="sm"
                    variant={'default' as never}
                    onClick={onSave}
                    disabled={!dirty || saving}
                    className="bg-primary text-primary-foreground hover:brightness-95"
                >
                    保存
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant={outlineOpen ? 'secondary' : 'ghost'}
                    onClick={onToggleOutline}
                    className="h-7 px-2"
                >
                    大纲
                </Button>
            </div>
        </div>
    )
}
