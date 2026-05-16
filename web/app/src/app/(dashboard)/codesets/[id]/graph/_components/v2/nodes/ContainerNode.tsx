'use client'

// 移植自 Understand-Anything 原型 components/ContainerNode.tsx
// 折叠态聚合容器：半透明大盒子，名字 + 子节点计数。点击 toggle 展开 / 折叠。
import { memo } from 'react'
import type { NodeProps } from '@xyflow/react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ContainerFlowNode } from '../../../_lib/v2/types'

/** Cluster 调色：8 种淡色循环，跟原型 LayerLegend 类似的 hue 滚动 */
const CLUSTER_PALETTE = [
    '#d4a574', // 金棕（主品调）
    '#7ba4c9', // 蓝
    '#5a9e6f', // 绿
    '#a78bfa', // 紫
    '#fdba74', // 橙
    '#7dd3fc', // 天蓝
    '#fda4af', // 粉
    '#6ee7b7', // 青绿
]
function paletteColor(i: number): string {
    return CLUSTER_PALETTE[i % CLUSTER_PALETTE.length]
}

function ContainerNodeComponent({ data, width, height }: NodeProps<ContainerFlowNode>) {
    const accent = paletteColor(data.colorIndex)
    const expanded = data.isExpanded

    const labelDimmed = data.name === '~'
    const labelText = labelDimmed ? '(root)' : data.name

    const handleToggle = (e: React.SyntheticEvent) => {
        e.stopPropagation()
        data.onToggle(data.containerId)
    }

    return (
        <div
            role="button"
            tabIndex={0}
            aria-expanded={expanded}
            aria-label={`${labelText} container, ${data.childCount} item(s), ${expanded ? 'expanded' : 'collapsed'}`}
            className={cn(
                'rounded-xl cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-primary/60',
                'backdrop-blur-sm',
                expanded ? 'bg-background/30' : 'bg-card/60 hover:bg-card/80',
            )}
            style={{
                width,
                height,
                border: expanded
                    ? `1.5px solid ${accent}88`
                    : `1px solid ${accent}55`,
                boxShadow: data.isDiffAffected ? '0 0 14px rgba(244,63,94,0.25)' : undefined,
            }}
            onClick={handleToggle}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleToggle(e)
                }
            }}
        >
            <div
                className="flex items-center justify-between font-serif px-4 py-3"
                style={{ color: accent, fontSize: 14 }}
            >
                <span className={cn('flex items-center gap-1.5 truncate', labelDimmed && 'opacity-60')}>
                    {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                    <span className="truncate">{labelText}</span>
                    {data.searchHitCount != null && data.searchHitCount > 0 && (
                        <span
                            className="ml-1 rounded-full bg-primary/20 px-1.5 py-[1px] font-mono text-[10px] text-primary"
                            style={{ color: accent }}
                        >
                            {data.searchHitCount} hit{data.searchHitCount !== 1 ? 's' : ''}
                        </span>
                    )}
                </span>
                <span
                    className="shrink-0 font-mono text-[11px]"
                    style={{ color: 'var(--color-text-secondary, #a39787)' }}
                >
                    {data.childCount}
                </span>
            </div>
        </div>
    )
}

const ContainerNode = memo(ContainerNodeComponent)
ContainerNode.displayName = 'ContainerNode'
export default ContainerNode
