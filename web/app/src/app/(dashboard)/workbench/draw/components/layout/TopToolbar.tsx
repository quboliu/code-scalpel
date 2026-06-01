'use client'

import {
    Code2,
    Download,
    FolderOpen,
    History,
    Menu,
    Moon,
    Pencil,
    Save,
    Sun,
} from 'lucide-react'
import Link from 'next/link'
import type { LayoutState } from '../../hooks/useLayoutPersistence'
import type { RegisteredEngineId } from '../../lib/engines/registry'

type Props = {
    state: LayoutState
    onSetTheme: (theme: LayoutState['theme']) => void
    engineId?: RegisteredEngineId
    title?: string
    onTitleClick?: () => void
    onMenuClick?: () => void
    onExportClick?: () => void
    exportControl?: React.ReactNode
    publishControl?: React.ReactNode
    saveBadge?: React.ReactNode
    onSourceClick?: () => void
    onSaveClick?: () => void
    canSave?: boolean
    onVersionHistoryClick?: () => void
}

// 引擎 chip 配色：照对方淡彩 small badge 风
const ENGINE_CHIP: Record<RegisteredEngineId, string> = {
    mermaid: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300',
    plantuml: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
    graphviz: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    d2: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300',
    markmap: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/30 dark:text-fuchsia-300',
    excalidraw: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300',
    drawio: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
}

/**
 * Draw 顶部工具条 —— 视觉对齐 ai-draw-nexus。
 *
 * 左：☰ menu + 标题（可点编辑）+ 引擎 chip + ✏️ 编辑笔
 * 右：只渲染已接入实际动作的 toolbar button；调用方未传回调的入口不显示，
 * 避免出现点击后无反馈的“空按钮”。
 * 末尾：主题切换（对方没有但我方保留）
 */
export function TopToolbar({
    state,
    onSetTheme,
    engineId,
    title = 'Untitled',
    onTitleClick,
    onMenuClick,
    onExportClick,
    exportControl,
    publishControl,
    saveBadge,
    onSourceClick,
    onSaveClick,
    canSave = false,
    onVersionHistoryClick,
}: Props) {
    const isDark =
        state.theme === 'dark' ||
        (state.theme === 'system' &&
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-color-scheme: dark)').matches)

    return (
        <div className="flex h-14 items-center gap-3 border-b border-border/60 bg-background px-4">
            {onMenuClick ? (
                <button
                    type="button"
                    aria-label="菜单"
                    onClick={onMenuClick}
                    className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                    <Menu size={18} />
                </button>
            ) : null}

            <Link
                href="/diagram-sets"
                aria-label="我的图集"
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
                <FolderOpen size={15} />
                <span>我的图集</span>
            </Link>

            <div className="mx-1 h-5 w-px bg-border/60" />

            <div className="flex flex-col gap-0.5 leading-none">
                {onTitleClick ? (
                    <button
                        type="button"
                        onClick={onTitleClick}
                        className="text-left text-base font-semibold tracking-tight hover:underline"
                    >
                        {title}
                    </button>
                ) : (
                    <span className="text-left text-base font-semibold tracking-tight">{title}</span>
                )}
                {engineId ? (
                    <span
                        className={`mt-0.5 inline-flex w-fit items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${ENGINE_CHIP[engineId]}`}
                    >
                        {engineId}
                    </span>
                ) : null}
            </div>

            {onTitleClick ? (
                <button
                    type="button"
                    aria-label="编辑标题"
                    onClick={onTitleClick}
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                    <Pencil size={14} />
                </button>
            ) : null}

            <div className="ml-auto flex items-center gap-1.5">
                {saveBadge}
                {publishControl}
                {exportControl ?? (
                    onExportClick ? <ToolbarButton icon={<Download size={15} />} label="Export" onClick={onExportClick} /> : null
                )}
                {onSourceClick ? <ToolbarButton icon={<Code2 size={15} />} label="Source" onClick={onSourceClick} /> : null}
                {onSaveClick ? (
                    <ToolbarButton
                        icon={<Save size={15} />}
                        label="Save"
                        onClick={onSaveClick}
                        disabled={!canSave}
                    />
                ) : null}
                {onVersionHistoryClick ? (
                    <ToolbarButton
                        icon={<History size={15} />}
                        label="Version History"
                        onClick={onVersionHistoryClick}
                    />
                ) : null}
                <div className="mx-1 h-5 w-px bg-border/60" />
                <button
                    type="button"
                    aria-label="切换主题"
                    title={`当前：${state.theme}（点击循环 light / dark / system）`}
                    onClick={() => {
                        const next: LayoutState['theme'] =
                            state.theme === 'light'
                                ? 'dark'
                                : state.theme === 'dark'
                                  ? 'system'
                                  : 'light'
                        onSetTheme(next)
                    }}
                    className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                    {isDark ? <Sun size={16} /> : <Moon size={16} />}
                </button>
            </div>
        </div>
    )
}

function ToolbarButton({
    icon,
    label,
    onClick,
    disabled,
}: {
    icon: React.ReactNode
    label: string
    onClick?: () => void
    disabled?: boolean
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-background px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
        >
            {icon}
            <span>{label}</span>
        </button>
    )
}
