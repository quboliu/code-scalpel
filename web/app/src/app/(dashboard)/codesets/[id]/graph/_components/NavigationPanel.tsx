'use client'

import { Navigation, ArrowDown, ArrowUpDown, X, Loader2, MapPin, Flag, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { AnalysisCallPath, AnalysisEntity } from '@/lib/api'
import type { KGNode } from '../_lib/types'

export type NavTarget = { id: string; label: string; kind?: string } | null

type Props = {
    origin: NavTarget
    destination: NavTarget
    /** Path lookup result; null = not yet queried */
    result: AnalysisCallPath | null
    loading: boolean
    error: string | null
    /** Max hop depth (passed to backend callPath, surfaced for UX) */
    maxDepth: number
    onMaxDepthChange?: (n: number) => void
    onClearOrigin: () => void
    onClearDestination: () => void
    onSwap: () => void
    onClearAll: () => void
    onFindRoute: () => void
    /** When user clicks a step, focus that node on canvas */
    onFocusStep?: (entity: AnalysisEntity) => void
    /** Called when panel is dismissed */
    onClose: () => void
    locale: string
}

/**
 * "导航规划" 面板（原型 §5）：
 *   起点 → 终点 → 最短调用路径 + turn-by-turn 步骤面板。
 * 复用后端 graph.analysis.callPath；前端不维护图遍历逻辑。
 *
 * 出现时机：用户在右键菜单选 "Set as Origin" 后挂载；也可手动 close。
 */
export function NavigationPanel({
    origin, destination, result, loading, error,
    maxDepth, onMaxDepthChange,
    onClearOrigin, onClearDestination, onSwap, onClearAll, onFindRoute, onFocusStep, onClose,
    locale,
}: Props) {
    const zh = locale === 'zh'
    const canFind = !!origin && !!destination && !loading

    return (
        <div className="absolute left-3 top-3 z-20 w-72 rounded-lg border bg-card shadow-lg">
            {/* Header */}
            <div className="flex items-center justify-between border-b px-3 py-2">
                <div className="flex items-center gap-2">
                    <Navigation className="h-4 w-4 text-blue-500" />
                    <span className="text-sm font-semibold">
                        {zh ? '导航规划' : 'Navigation'}
                    </span>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    title={zh ? '关闭' : 'Close'}
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>

            {/* Slots */}
            <div className="space-y-1 px-3 py-2">
                <Slot
                    icon={<MapPin className="h-3.5 w-3.5 text-emerald-500" />}
                    label={zh ? '起点' : 'Origin'}
                    target={origin}
                    onClear={onClearOrigin}
                    placeholderHint={zh ? '右键节点 → "设为起点"' : 'Right-click → "Set as Origin"'}
                />
                <div className="flex justify-center py-0.5">
                    <button
                        type="button"
                        onClick={onSwap}
                        disabled={!origin || !destination}
                        className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
                        title={zh ? '交换起点终点' : 'Swap'}
                    >
                        <ArrowUpDown className="h-3.5 w-3.5" />
                    </button>
                </div>
                <Slot
                    icon={<Flag className="h-3.5 w-3.5 text-rose-500" />}
                    label={zh ? '终点' : 'Destination'}
                    target={destination}
                    onClear={onClearDestination}
                    placeholderHint={zh ? '右键节点 → "设为终点"' : 'Right-click → "Set as Destination"'}
                />
            </div>

            {/* Controls */}
            <div className="flex items-center gap-2 border-t px-3 py-2">
                <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    {zh ? '最大跳数' : 'Max hops'}
                    <input
                        type="number"
                        min={1}
                        max={20}
                        value={maxDepth}
                        onChange={e => onMaxDepthChange?.(Math.max(1, Math.min(20, Number(e.target.value) || 8)))}
                        className="ml-1 h-6 w-12 rounded border bg-background px-1 text-xs"
                    />
                </label>
                <div className="flex-1" />
                <Button size="sm" variant="ghost" onClick={onClearAll} className="h-7 px-2 text-xs">
                    <RotateCcw className="mr-1 h-3 w-3" />
                    {zh ? '清空' : 'Clear'}
                </Button>
                <Button
                    size="sm"
                    variant="primary"
                    onClick={onFindRoute}
                    disabled={!canFind}
                    className="h-7 px-3 text-xs"
                >
                    {loading
                        ? <><Loader2 className="mr-1 h-3 w-3 animate-spin" />{zh ? '查找…' : 'Searching…'}</>
                        : (zh ? '查找路径' : 'Find Route')}
                </Button>
            </div>

            {/* Result */}
            {(error || result) && (
                <div className="max-h-72 overflow-y-auto border-t">
                    {error && (
                        <div className="px-3 py-2 text-xs text-destructive">{error}</div>
                    )}
                    {result && !result.found && (
                        <div className="px-3 py-3 text-xs text-muted-foreground">
                            {zh
                                ? `在 ${maxDepth} 跳之内找不到从起点到终点的调用路径。`
                                : `No call path found within ${maxDepth} hops.`}
                        </div>
                    )}
                    {result && result.found && (
                        <ol className="px-2 py-2 text-xs">
                            <div className="px-1 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                                {zh
                                    ? `路径 · ${result.path.length} 站 · ${result.depth} 跳`
                                    : `Route · ${result.path.length} stops · ${result.depth} hops`}
                            </div>
                            {result.path.map((entity, idx) => (
                                <li key={`${entity.id}-${idx}`} className="flex items-start gap-2 px-1 py-1">
                                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-[10px] font-semibold text-blue-600">
                                        {idx + 1}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => onFocusStep?.(entity)}
                                        className="min-w-0 flex-1 truncate text-left text-foreground hover:text-blue-600 hover:underline"
                                        title={entity.qualified_name || entity.name}
                                    >
                                        {entity.name}
                                        {entity.file && (
                                            <span className="ml-1 text-[10px] text-muted-foreground">
                                                {entity.file.split('/').pop()}
                                                {entity.start_line ? `:${entity.start_line}` : ''}
                                            </span>
                                        )}
                                    </button>
                                    {idx < result.path.length - 1 && (
                                        <ArrowDown className="mt-1 h-3 w-3 shrink-0 text-muted-foreground" />
                                    )}
                                </li>
                            ))}
                        </ol>
                    )}
                </div>
            )}
        </div>
    )
}

function Slot({
    icon, label, target, onClear, placeholderHint,
}: {
    icon: React.ReactNode
    label: string
    target: NavTarget
    onClear: () => void
    placeholderHint: string
}) {
    return (
        <div className="flex items-center gap-2 rounded border bg-background px-2 py-1.5">
            {icon}
            <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
                {target ? (
                    <span className="truncate text-xs font-medium text-foreground" title={target.label}>{target.label}</span>
                ) : (
                    <span className="truncate text-[11px] italic text-muted-foreground">{placeholderHint}</span>
                )}
            </div>
            {target && (
                <button
                    type="button"
                    onClick={onClear}
                    className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                    title="Clear"
                >
                    <X className="h-3 w-3" />
                </button>
            )}
        </div>
    )
}

/** Helper to build a NavTarget from a KGNode */
export function navTargetFromNode(node: KGNode): NavTarget {
    return { id: node.id, label: node.displayLabel || node.label || node.id, kind: node.type }
}

