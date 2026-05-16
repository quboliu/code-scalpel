'use client'

// 顶部分组切换条 —— 顶层 tab 数据来自 GraphGroup（package mode = 包视图，layer mode = 启发式架构层）。
// 最左侧带一个 view mode 切换器（📦 Packages / 🏛️ Architecture）。
import { Boxes, Building2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { GraphGroup, GraphViewMode } from '../lib/graphGroup'

interface LayerTabsProps {
    groups: GraphGroup[]
    activeId: string | null
    onChange: (id: string | null) => void
    viewMode: GraphViewMode
    onViewModeChange: (mode: GraphViewMode) => void
    locale: string
}

export function LayerTabs({ groups, activeId, onChange, viewMode, onViewModeChange, locale }: LayerTabsProps) {
    const isZh = locale === 'zh'

    const modeLabel = viewMode === 'package'
        ? (isZh ? `包 (${groups.length})` : `Packages (${groups.length})`)
        : (isZh ? `架构 (${groups.length})` : `Architecture (${groups.length})`)

    return (
        <div className="flex items-center gap-1 border-b border-border/30 bg-card/40 px-3 py-1.5 overflow-x-auto">
            {/* mode toggle */}
            <div
                role="tablist"
                aria-label={isZh ? '视图模式' : 'View mode'}
                className="mr-2 flex shrink-0 items-center rounded-md border border-border/40 bg-background/40 p-0.5"
            >
                <ModeButton
                    icon={Boxes}
                    label={isZh ? '包' : 'Packages'}
                    title={isZh ? '按 Go 原生包结构（默认）' : 'By Go package structure (default)'}
                    active={viewMode === 'package'}
                    onClick={() => onViewModeChange('package')}
                />
                <ModeButton
                    icon={Building2}
                    label={isZh ? '架构' : 'Architecture'}
                    title={isZh ? '按启发式架构层（关键字推断）' : 'By heuristic architecture layers (keyword-inferred)'}
                    active={viewMode === 'layer'}
                    onClick={() => onViewModeChange('layer')}
                />
            </div>

            {/* group count badge */}
            <div className="flex shrink-0 items-center gap-1.5 pr-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span>{modeLabel}</span>
            </div>

            {/* Overview + group tabs */}
            <Tab
                active={activeId === null}
                label={isZh ? '总览' : 'Overview'}
                onClick={() => onChange(null)}
            />
            {groups.length === 0 && (
                <span className="px-2 text-[11px] text-muted-foreground/70">
                    {isZh ? '无分组数据' : 'No groups'}
                </span>
            )}
            {groups.map((g) => (
                <Tab
                    key={g.id}
                    active={activeId === g.id}
                    label={g.name}
                    accent={g.accent}
                    count={g.nodeIds.length}
                    title={g.description}
                    onClick={() => onChange(g.id)}
                />
            ))}
        </div>
    )
}

function ModeButton({
    icon: Icon, label, title, active, onClick,
}: {
    icon: typeof Boxes
    label: string
    title: string
    active: boolean
    onClick: () => void
}) {
    return (
        <button
            type="button"
            role="tab"
            aria-selected={active}
            title={title}
            onClick={onClick}
            className={cn(
                'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] transition-colors',
                active
                    ? 'bg-card text-foreground shadow-sm border border-border/40'
                    : 'text-muted-foreground hover:text-foreground',
            )}
        >
            <Icon className="h-3 w-3" />
            <span>{label}</span>
        </button>
    )
}

function Tab({
    active, label, accent, count, title, onClick,
}: {
    active: boolean
    label: string
    accent?: string
    count?: number
    title?: string
    onClick: () => void
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={title}
            className={cn(
                'group inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors',
                active
                    ? 'bg-card text-foreground border border-border/60'
                    : 'text-muted-foreground hover:text-foreground hover:bg-card/60',
            )}
        >
            {accent && (
                <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: accent, opacity: active ? 1 : 0.5 }}
                    aria-hidden
                />
            )}
            <span className="whitespace-nowrap">{label}</span>
            {count != null && (
                <span className="font-mono text-[10px] text-muted-foreground/70">{count}</span>
            )}
        </button>
    )
}
