'use client'

// 移植自 Understand-Anything 原型 components/LayerClusterNode.tsx
// 架构 Layer 集群头：全宽 banner，layer name + 描述 + 子节点计数。
import { memo } from 'react'
import type { NodeProps } from '@xyflow/react'
import { cn } from '@/lib/utils'
import type { LayerClusterFlowNode } from '../../../_lib/v2/types'

function LayerClusterNodeComponent({ data, width, height }: NodeProps<LayerClusterFlowNode>) {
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
                'cursor-pointer rounded-2xl backdrop-blur-sm transition-all focus:outline-none focus:ring-2 focus:ring-primary/60',
                'bg-card/40 hover:bg-card/70',
            )}
            style={{
                width,
                height,
                border: `1.5px solid ${data.accent}55`,
                boxShadow: data.isActive ? `0 0 24px ${data.accent}44` : undefined,
            }}
        >
            <div className="flex h-full items-center justify-between p-4">
                <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.18em]" style={{ color: data.accent }}>
                        Layer
                    </div>
                    <div className="mt-0.5 truncate font-serif text-xl text-foreground" title={data.name}>
                        {data.name}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {data.description}
                    </div>
                </div>
                <div className="shrink-0 text-right">
                    <div className="font-serif text-3xl text-foreground leading-none">{data.childCount}</div>
                    <div className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">nodes</div>
                </div>
            </div>
        </div>
    )
}

const LayerClusterNode = memo(LayerClusterNodeComponent)
LayerClusterNode.displayName = 'LayerClusterNode'
export default LayerClusterNode
