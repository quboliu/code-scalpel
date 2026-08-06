import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    Background,
    BackgroundVariant,
    Controls,
    MiniMap,
    ReactFlow,
    useReactFlow,
    type NodeMouseHandler,
    type Viewport,
} from '@xyflow/react'
import { Sparkles } from 'lucide-react'

import styles from '../cards.module.css'
import { CardsBreadcrumb } from './CardsBreadcrumb'
import { CardsLayerLegend } from './CardsLayerLegend'
import { CardsNodeTooltip, type CardsNodeTooltipState } from './CardsNodeTooltip'
import { cardsNodeTypes } from './CardsNodes'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import type {
    CardsFlowEdge,
    CardsFlowNode,
    CardsLayer,
    CardsNodeData,
    CardsPackage,
} from '../lib/cardsModel'
import type { CardsLocale } from '../lib/locales'
import type { CardsViewportBounds } from '../lib/cardsContainerViewport'

export function CardsGraphCanvas({
    nodes,
    edges,
    locale,
    layers,
    activeLayer,
    activePackage,
    sliceKey,
    selectedNodeId,
    focusedNodeId,
    containerFocusNodeId,
    tourHighlightedNodeIds,
    viewLabel,
    selectedEdgeCount,
    displayEdgeCount,
    tourActive,
    tourLayerTitle,
    onNodeClick,
    onPaneClick,
    onProjectOverview,
    onLayerOverview,
    onTourPrevious,
    onTourNext,
    onTourEnd,
    onClearFocus,
    onContainerFocusDone,
    onViewportMoveStart,
    onViewportMove,
}: {
    nodes: CardsFlowNode[]
    edges: CardsFlowEdge[]
    locale: CardsLocale
    layers: CardsLayer[]
    activeLayer: CardsLayer | null
    activePackage: CardsPackage | null
    sliceKey: string
    selectedNodeId: string | null
    focusedNodeId: string | null
    containerFocusNodeId: string | null
    tourHighlightedNodeIds: string[]
    viewLabel: string
    selectedEdgeCount: number
    displayEdgeCount: number
    tourActive: boolean
    tourLayerTitle?: string
    onNodeClick: NodeMouseHandler<CardsFlowNode>
    onPaneClick: () => void
    onProjectOverview: () => void
    onLayerOverview: () => void
    onTourPrevious: () => void
    onTourNext: () => void
    onTourEnd: () => void
    onClearFocus: () => void
    onContainerFocusDone: () => void
    onViewportMoveStart?: (event: MouseEvent | TouchEvent | null, viewport: Viewport, bounds?: CardsViewportBounds) => void
    onViewportMove?: (event: MouseEvent | TouchEvent | null, viewport: Viewport, bounds?: CardsViewportBounds) => void
}) {
    const [tooltip, setTooltip] = useState<CardsNodeTooltipState | null>(null)
    const [tourFitPending, setTourFitPending] = useState(false)
    const flowWrapRef = useRef<HTMLElement | null>(null)
    const countsByNode = useMemo(() => buildNodeHoverStats(edges), [edges])
    const showTooltip = useCallback<NodeMouseHandler<CardsFlowNode>>((event, node) => {
        const stats = countsByNode.get(node.id) ?? { incomingCount: 0, outgoingCount: 0, tags: [] }
        setTooltip({
            node,
            x: event.clientX,
            y: event.clientY,
            incomingCount: stats.incomingCount,
            outgoingCount: stats.outgoingCount,
            tags: stats.tags,
        })
    }, [countsByNode])
    const hideTooltip = useCallback<NodeMouseHandler<CardsFlowNode>>(() => setTooltip(null), [])
    const handlePaneClick = useCallback(() => {
        setTooltip(null)
        onPaneClick()
    }, [onPaneClick])
    const currentBounds = useCallback((): CardsViewportBounds | undefined => {
        const rect = flowWrapRef.current?.getBoundingClientRect()
        if (!rect) return undefined
        return { width: rect.width, height: rect.height }
    }, [])
    const handleMoveStart = useCallback((event: MouseEvent | TouchEvent | null, viewport: Viewport) => {
        onViewportMoveStart?.(event, viewport, currentBounds())
    }, [currentBounds, onViewportMoveStart])
    const handleMove = useCallback((event: MouseEvent | TouchEvent | null, viewport: Viewport) => {
        onViewportMove?.(event, viewport, currentBounds())
    }, [currentBounds, onViewportMove])

    return (
        <section className={styles.flowWrap} ref={flowWrapRef} data-testid="ua-cards-flow-wrap">
            <ReactFlow<CardsFlowNode, CardsFlowEdge>
                nodes={nodes}
                edges={edges}
                nodeTypes={cardsNodeTypes}
                onNodeClick={onNodeClick}
                onNodeMouseEnter={showTooltip}
                onNodeMouseMove={showTooltip}
                onNodeMouseLeave={hideTooltip}
                onPaneClick={handlePaneClick}
                onMoveStart={handleMoveStart}
                onMove={handleMove}
                nodesDraggable={false}
                nodesConnectable={false}
                edgesFocusable={false}
                edgesReconnectable={false}
                elementsSelectable
                fitView
                fitViewOptions={{ padding: 0.18, minZoom: 0.08, maxZoom: 1.15 }}
                minZoom={0.03}
                maxZoom={2}
                panOnScroll
                selectionOnDrag={false}
                colorMode="dark"
                onlyRenderVisibleElements
            >
                <Background variant={BackgroundVariant.Dots} color="rgba(212,165,116,0.15)" gap={20} size={1} />
                <Controls />
                <MiniMap
                    nodeColor={(node) => (node.data as CardsNodeData).accent || '#1a1a1a'}
                    maskColor="rgba(10,10,10,0.72)"
                    className={styles.minimap}
                />
                <AutoFitOnModel sliceKey={sliceKey} />
                <SelectedNodeFitView selectedNodeId={tourHighlightedNodeIds.length > 0 ? null : selectedNodeId} sliceKey={sliceKey} />
                <ContainerFocusFitView containerFocusNodeId={containerFocusNodeId} onDone={onContainerFocusDone} />
                <TourHighlightedFitView
                    tourHighlightedNodeIds={tourHighlightedNodeIds}
                    sliceKey={sliceKey}
                    onPendingChange={setTourFitPending}
                />
            </ReactFlow>
            <CardsNodeTooltip tooltip={tooltip} locale={locale} />
            <CardsBreadcrumb
                locale={locale}
                activeLayer={activeLayer}
                activePackage={activePackage}
                onProjectOverview={onProjectOverview}
                onLayerOverview={onLayerOverview}
            />
            <CardsLayerLegend layers={layers} activeLayer={activeLayer} locale={locale} />
            <div className={styles.graphHint}>
                <span>{viewLabel}</span>
                <span>{locale.common.neighbors}: {selectedNodeId ? selectedEdgeCount : displayEdgeCount}</span>
                <span>{locale.common.pressKeyboard}</span>
            </div>
            {focusedNodeId && (
                <div className={styles.focusFloating} data-testid="ua-cards-focus-banner">
                    <span>{locale.common.showingNeighborhood}</span>
                    <button type="button" onClick={onClearFocus}>{locale.common.unfocus}</button>
                </div>
            )}
            {tourActive && (
                <div className={styles.tourFloating}>
                    <Sparkles />
                    <span>{locale.common.locatingTour}: {tourLayerTitle}</span>
                    <button type="button" onClick={onTourPrevious}>{locale.common.previous}</button>
                    <button type="button" onClick={onTourNext}>{locale.common.next}</button>
                    <button type="button" onClick={onTourEnd}>{locale.common.end}</button>
                </div>
            )}
            {tourFitPending && (
                <div className={styles.graphLoadingOverlay} data-testid="ua-cards-tour-fit-pending">
                    <span>{locale.common.locatingTour}...</span>
                </div>
            )}
        </section>
    )
}

function ContainerFocusFitView({ containerFocusNodeId, onDone }: { containerFocusNodeId: string | null; onDone: () => void }) {
    const { getNode, getViewport, setCenter } = useReactFlow<CardsFlowNode, CardsFlowEdge>()
    // #9：reduced-motion 下 tour/container 聚焦居中即时完成（时长与收尾延迟归零）。
    const reducedMotion = useReducedMotion()
    const fittedRef = useRef<string | null>(null)
    useEffect(() => {
        if (!containerFocusNodeId) {
            fittedRef.current = null
            return
        }
        if (fittedRef.current === containerFocusNodeId) return
        let cancelled = false
        let raf = 0
        let frame = 0
        const tick = () => {
            if (cancelled) return
            const node = getNode(containerFocusNodeId)
            if (node && !node.hidden) {
                const width = typeof node.width === 'number' ? node.width : Number(node.style?.width ?? 360)
                const height = typeof node.height === 'number' ? node.height : Number(node.style?.height ?? 180)
                const { zoom } = getViewport()
                setCenter(node.position.x + width / 2, node.position.y + height / 2, { zoom, duration: reducedMotion ? 0 : 360 })
                fittedRef.current = containerFocusNodeId
                window.setTimeout(onDone, reducedMotion ? 0 : 380)
                return
            }
            frame += 1
            if (frame < 120) {
                raf = requestAnimationFrame(tick)
                return
            }
            onDone()
        }
        raf = requestAnimationFrame(tick)
        return () => {
            cancelled = true
            cancelAnimationFrame(raf)
        }
    }, [containerFocusNodeId, getNode, getViewport, onDone, reducedMotion, setCenter])
    return null
}

function buildNodeHoverStats(edges: CardsFlowEdge[]): Map<string, { incomingCount: number; outgoingCount: number; tags: string[] }> {
    const stats = new Map<string, { incomingCount: number; outgoingCount: number; tags: Set<string> }>()
    const ensure = (nodeId: string) => {
        const current = stats.get(nodeId)
        if (current) return current
        const next = { incomingCount: 0, outgoingCount: 0, tags: new Set<string>() }
        stats.set(nodeId, next)
        return next
    }

    for (const edge of edges) {
        if (edge.hidden) continue
        const source = ensure(edge.source)
        const target = ensure(edge.target)
        source.outgoingCount += 1
        target.incomingCount += 1
        const relType = edge.data?.relType
        if (relType) {
            for (const part of relType.split(',').map((item) => item.trim()).filter(Boolean)) {
                source.tags.add(part)
                target.tags.add(part)
            }
        }
    }

    return new Map(Array.from(stats.entries()).map(([nodeId, value]) => [
        nodeId,
        {
            incomingCount: value.incomingCount,
            outgoingCount: value.outgoingCount,
            tags: Array.from(value.tags).sort(),
        },
    ]))
}

function AutoFitOnModel({ sliceKey }: { sliceKey: string }) {
    const fittedRef = useRef(false)
    const { fitView } = useReactFlow()
    // #9：reduced-motion 下切片切换的自动 fitView 即时完成。
    const reducedMotion = useReducedMotion()
    useEffect(() => {
        fittedRef.current = false
    }, [sliceKey])
    useEffect(() => {
        if (fittedRef.current) return
        fittedRef.current = true
        const raf = requestAnimationFrame(() => fitView({ duration: reducedMotion ? 0 : 400, padding: 0.18 }))
        return () => cancelAnimationFrame(raf)
    }, [fitView, reducedMotion, sliceKey])
    return null
}

function SelectedNodeFitView({ selectedNodeId, sliceKey }: { selectedNodeId: string | null; sliceKey: string }) {
    const { getNode, setCenter } = useReactFlow()
    // #9：reduced-motion 下选中居中即时完成。
    const reducedMotion = useReducedMotion()
    useEffect(() => {
        if (!selectedNodeId) return
        const timeout = window.setTimeout(() => {
            const node = getNode(selectedNodeId)
            if (!node) return
            const width = typeof node.width === 'number' ? node.width : Number(node.style?.width ?? 240)
            const height = typeof node.height === 'number' ? node.height : Number(node.style?.height ?? 120)
            setCenter(node.position.x + width / 2, node.position.y + height / 2, { zoom: 1, duration: reducedMotion ? 0 : 450 })
        }, 140)
        return () => window.clearTimeout(timeout)
    }, [getNode, reducedMotion, selectedNodeId, setCenter, sliceKey])
    return null
}

function TourHighlightedFitView({
    tourHighlightedNodeIds,
    sliceKey,
    onPendingChange,
}: {
    tourHighlightedNodeIds: string[]
    sliceKey: string
    onPendingChange: (pending: boolean) => void
}) {
    const { fitView, getNode } = useReactFlow<CardsFlowNode, CardsFlowEdge>()
    // #9：reduced-motion 下 tour 高亮镜头移动即时完成。
    const reducedMotion = useReducedMotion()
    const targetKey = `${sliceKey}\n${tourHighlightedNodeIds.join('\n')}`
    useEffect(() => {
        if (tourHighlightedNodeIds.length === 0) {
            onPendingChange(false)
            return
        }
        let cancelled = false
        let raf = 0
        let frame = 0
        onPendingChange(true)

        const tick = () => {
            if (cancelled) return
            const ready = tourHighlightedNodeIds.every((id) => {
                const node = getNode(id)
                return !!node && !node.hidden
            })
            if (ready) {
                fitView({
                    nodes: tourHighlightedNodeIds.map((id) => ({ id })),
                    duration: reducedMotion ? 0 : 450,
                    padding: 0.3,
                    maxZoom: 1.15,
                    minZoom: 0.08,
                })
                onPendingChange(false)
                return
            }
            frame += 1
            if (frame < 180) {
                raf = requestAnimationFrame(tick)
                return
            }
            fitView({ duration: reducedMotion ? 0 : 450, padding: 0.18 })
            onPendingChange(false)
        }

        raf = requestAnimationFrame(tick)
        return () => {
            cancelled = true
            cancelAnimationFrame(raf)
        }
    }, [fitView, getNode, onPendingChange, reducedMotion, targetKey, tourHighlightedNodeIds])
    return null
}
