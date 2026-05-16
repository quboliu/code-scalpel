'use client'

// 移植自 Understand-Anything 原型 components/CustomNode.tsx
// 信息卡片节点本体：左 3px 色条 + 类型徽章 + 衬线大字标题 + AI summary 一行。
// token 适配到我们 P1 的 dark-luxury / light 双主题 CSS 变量。
import { memo } from 'react'
import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import { cn } from '@/lib/utils'
import type { CustomFlowNode, CustomNodeData } from '../../../_lib/v2/types'

/** 节点类型 → CSS var 颜色（与 P1 globals.css 的 --color-node-* 同源）*/
const TYPE_TO_VAR: Record<string, string> = {
    file: 'var(--color-node-file, #4a7c9b)',
    function: 'var(--color-node-function, #5a9e6f)',
    method: 'var(--color-node-function, #5a9e6f)',
    class: 'var(--color-node-class, #8b6fb0)',
    struct: 'var(--color-node-class, #8b6fb0)',
    interface: 'var(--color-node-service, #a78bfa)',
    package: 'var(--color-node-module, #c9a06c)',
    module: 'var(--color-node-module, #c9a06c)',
    concept: 'var(--color-node-concept, #b07a8a)',
    config: 'var(--color-node-config, #5eead4)',
    document: 'var(--color-node-document, #7dd3fc)',
    service: 'var(--color-node-service, #a78bfa)',
    table: 'var(--color-node-table, #6ee7b7)',
    endpoint: 'var(--color-node-endpoint, #fdba74)',
    pipeline: 'var(--color-node-pipeline, #fda4af)',
    schema: 'var(--color-node-schema, #fcd34d)',
    resource: 'var(--color-node-resource, #a5b4fc)',
    variable: 'var(--color-node-endpoint, #fdba74)',
    constant: 'var(--color-node-schema, #fcd34d)',
    enum: 'var(--color-node-pipeline, #fda4af)',
    field: 'var(--color-node-schema, #fcd34d)',
    basicblock: 'var(--color-node-pipeline, #fda4af)',
}

const COMPLEXITY_TEXT: Record<string, string> = {
    simple: 'text-emerald-400',
    moderate: 'text-amber-400',
    complex: 'text-rose-400',
}

function CustomNodeComponent({ id, data }: NodeProps<CustomFlowNode>) {
    const barColor = TYPE_TO_VAR[data.nodeType] ?? TYPE_TO_VAR.file
    const complexityClass = COMPLEXITY_TEXT[data.complexity] ?? COMPLEXITY_TEXT.simple

    const ringClasses = data.isSelected
        ? 'ring-2 ring-primary shadow-[0_0_20px_var(--glow-accent,rgba(212,165,116,0.4))]'
        : data.isHighlighted
            ? 'ring-2 ring-primary/60'
            : data.isNeighbor
                ? 'ring-1 ring-primary/30'
                : ''

    const diffClasses = data.isDiffChanged
        ? 'ring-2 ring-rose-500 shadow-[0_0_16px_rgba(244,63,94,0.35)]'
        : data.isDiffAffected
            ? 'ring-1 ring-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.25)]'
            : data.isDiffFaded
                ? 'opacity-30 saturate-50'
                : ''

    const selectionFade = data.isSelectionFaded ? 'opacity-30' : ''

    const name = data.label ?? 'unnamed'
    const truncated = name.length > 28 ? name.slice(0, 26) + '…' : name

    return (
        <div
            className={cn(
                'relative min-w-[200px] max-w-[240px] overflow-hidden rounded-lg cursor-pointer',
                'transition-[box-shadow,outline,opacity,filter] duration-200',
                // light：白底 + 中性深灰边 + 中等阴影
                'border border-slate-300 bg-white shadow-[0_2px_6px_rgba(15,23,42,0.08)] hover:shadow-[0_4px_14px_rgba(15,23,42,0.16)]',
                // dark-luxury：玻璃面板 + 金棕半透明边 + 深阴影
                'dark:border-border/40 dark:bg-card/95 dark:backdrop-blur-sm dark:shadow-[0_2px_8px_rgba(0,0,0,0.25)] dark:hover:shadow-[0_4px_16px_rgba(0,0,0,0.35)]',
                ringClasses,
                diffClasses,
                selectionFade,
            )}
            onClick={() => data.onNodeClick?.(id)}
        >
            {/* 左侧 3px 类型色条 */}
            <div
                className="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-lg"
                style={{ backgroundColor: barColor }}
                aria-hidden
            />

            <Handle
                type="target"
                position={Position.Top}
                className="!h-2 !w-2 !border-0"
                style={{ backgroundColor: 'var(--color-text-muted, #6b5f53)' }}
            />

            <div className="pl-4 pr-3 py-2">
                <div className="mb-1 flex items-center justify-between gap-2">
                    <span
                        className="text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: barColor }}
                    >
                        {data.nodeType}
                    </span>
                    <div className="flex items-center gap-1.5">
                        <span className={cn('font-mono text-[9px]', complexityClass)}>
                            {data.complexity}
                        </span>
                        {data.tags?.includes('tested') && (
                            <span
                                aria-label="tested"
                                title="has tests"
                                className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_4px_rgba(52,211,153,0.6)]"
                            />
                        )}
                    </div>
                </div>

                <div
                    className="truncate font-serif text-sm leading-tight text-foreground"
                    title={data.label}
                >
                    {truncated}
                </div>

                {data.summary && (
                    <div className="mt-1 line-clamp-2 text-[11px] leading-tight text-muted-foreground">
                        {data.summary}
                    </div>
                )}
            </div>

            <Handle
                type="source"
                position={Position.Bottom}
                className="!h-2 !w-2 !border-0"
                style={{ backgroundColor: 'var(--color-text-muted, #6b5f53)' }}
            />
        </div>
    )
}

const CustomNode = memo(CustomNodeComponent)
CustomNode.displayName = 'CustomNode'
export default CustomNode
