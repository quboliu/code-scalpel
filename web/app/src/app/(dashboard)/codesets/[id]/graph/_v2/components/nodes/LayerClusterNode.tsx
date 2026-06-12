'use client'

// 移植自 Understand-Anything 原型 components/LayerClusterNode.tsx
// 架构 Layer 集群头：全宽 banner，layer name + 描述 + 子节点计数。
import { memo } from 'react'
import type { NodeProps } from '@xyflow/react'
import { cn } from '@/lib/utils'
import type { LayerClusterFlowNode } from '../../lib/v2Types'

function isDarkLuxury(): boolean {
    if (typeof document === 'undefined') return false
    return document.documentElement.getAttribute('data-theme') === 'dark-luxury'
}

function LayerClusterNodeComponent({ data, width, height }: NodeProps<LayerClusterFlowNode>) {
    const dark = isDarkLuxury()
    const borderAlpha = dark ? '55' : 'cc'  // light 下白底要更深 alpha 才看见
    const bgClass = dark ? 'bg-card/40 hover:bg-card/70' : 'bg-white hover:bg-slate-50 shadow-[0_2px_8px_rgba(15,23,42,0.06)]'
    const isCommunity = data.variant === 'community'
    const kicker = isCommunity ? 'Community' : 'Layer'
    const metricLabel = data.metricLabel || 'nodes'
    const actionLabel = data.actionLabel || (isCommunity ? 'Open L2' : undefined)

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={() => data.onClick(data.layerId)}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    data.onClick(data.layerId)
                }
            }}
            className={cn(
                'cursor-pointer rounded-lg backdrop-blur-sm transition-all focus:outline-none focus:ring-2 focus:ring-primary/60',
                bgClass,
            )}
            style={{
                width,
                height,
                border: `1.5px solid ${data.accent}${borderAlpha}`,
                boxShadow: data.isActive ? `0 0 24px ${data.accent}44` : undefined,
            }}
        >
            <div className="flex h-full min-w-0 items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.18em]" style={{ color: data.accent }}>
                        {kicker}
                    </div>
                    <div className="mt-0.5 truncate font-serif text-xl text-foreground" title={data.name}>
                        {data.name}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {data.description}
                    </div>
                    <div className="mt-2 flex min-w-0 items-center gap-2 text-[10px] uppercase tracking-wider text-muted-foreground/80">
                        {data.weightLabel && <span className="truncate">{data.weightLabel}</span>}
                        {actionLabel && <span className="shrink-0" style={{ color: data.accent }}>{actionLabel}</span>}
                    </div>
                </div>
                <div className="shrink-0 text-right">
                    <div className="font-serif text-3xl text-foreground leading-none">{data.childCount}</div>
                    <div className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">{metricLabel}</div>
                </div>
            </div>
        </div>
    )
}

const LayerClusterNode = memo(LayerClusterNodeComponent)
LayerClusterNode.displayName = 'LayerClusterNode'
export default LayerClusterNode
