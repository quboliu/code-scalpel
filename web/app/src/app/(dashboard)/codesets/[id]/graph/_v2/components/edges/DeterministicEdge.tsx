'use client'

import { BaseEdge, type EdgeProps } from '@xyflow/react'
import { edgePath, styleForSemantic, type EdgeSemantic, type EdgeSpan } from '../../lib/mapEdges'

type DeterministicEdgeData = {
    span?: EdgeSpan
    semantic?: EdgeSemantic
    lane?: number
    weight?: number
    sourceId?: string
    targetId?: string
}

export default function DeterministicEdge({
    sourceX,
    sourceY,
    targetX,
    targetY,
    source,
    target,
    data,
    selected,
}: EdgeProps) {
    const edgeData = (data || {}) as DeterministicEdgeData
    const semantic = edgeData.semantic || 'other'
    const spec = styleForSemantic(semantic, edgeData.weight || 1)
    const isL1 = edgeData.span === 'l1'
    const path = edgePath({
        sourceX,
        sourceY,
        targetX,
        targetY,
        sourceId: edgeData.sourceId || source,
        targetId: edgeData.targetId || target,
        span: edgeData.span || 'l2',
        semantic,
        lane: edgeData.lane || 0,
    })

    return (
        <BaseEdge
            path={path}
            style={{
                stroke: spec.color,
                strokeWidth: selected ? spec.width + 1 : spec.width,
                strokeDasharray: spec.dash,
                opacity: selected ? 0.95 : (isL1 ? 0.86 : 0.72),
            }}
        />
    )
}
