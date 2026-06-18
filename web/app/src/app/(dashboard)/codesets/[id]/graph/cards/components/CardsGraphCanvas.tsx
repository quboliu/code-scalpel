import { useEffect, useRef } from 'react'
import {
    Background,
    BackgroundVariant,
    Controls,
    MiniMap,
    ReactFlow,
    useReactFlow,
    type NodeMouseHandler,
} from '@xyflow/react'
import { Sparkles } from 'lucide-react'

import styles from '../cards.module.css'
import { CardsBreadcrumb } from './CardsBreadcrumb'
import { cardsNodeTypes } from './CardsNodes'
import type {
    CardsFlowEdge,
    CardsFlowNode,
    CardsLayer,
    CardsNodeData,
    CardsPackage,
} from '../lib/cardsModel'
import type { CardsLocale } from '../lib/locales'

export function CardsGraphCanvas({
    nodes,
    edges,
    locale,
    activeLayer,
    activePackage,
    sliceKey,
    nodeCount,
    selectedNodeId,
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
}: {
    nodes: CardsFlowNode[]
    edges: CardsFlowEdge[]
    locale: CardsLocale
    activeLayer: CardsLayer | null
    activePackage: CardsPackage | null
    sliceKey: string
    nodeCount: number
    selectedNodeId: string | null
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
}) {
    return (
        <section className={styles.flowWrap}>
            <ReactFlow<CardsFlowNode, CardsFlowEdge>
                nodes={nodes}
                edges={edges}
                nodeTypes={cardsNodeTypes}
                onNodeClick={onNodeClick}
                onPaneClick={onPaneClick}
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
                <AutoFitOnModel sliceKey={sliceKey} nodeCount={nodeCount} />
                <SelectedNodeFitView selectedNodeId={selectedNodeId} sliceKey={sliceKey} />
            </ReactFlow>
            <CardsBreadcrumb
                locale={locale}
                activeLayer={activeLayer}
                activePackage={activePackage}
                onProjectOverview={onProjectOverview}
                onLayerOverview={onLayerOverview}
            />
            <div className={styles.graphHint}>
                <span>{viewLabel}</span>
                <span>{locale.common.neighbors}: {selectedNodeId ? selectedEdgeCount : displayEdgeCount}</span>
                <span>{locale.common.pressKeyboard}</span>
            </div>
            {tourActive && (
                <div className={styles.tourFloating}>
                    <Sparkles />
                    <span>{locale.common.locatingTour}: {tourLayerTitle}</span>
                    <button type="button" onClick={onTourPrevious}>{locale.common.previous}</button>
                    <button type="button" onClick={onTourNext}>{locale.common.next}</button>
                    <button type="button" onClick={onTourEnd}>{locale.common.end}</button>
                </div>
            )}
        </section>
    )
}

function AutoFitOnModel({ sliceKey, nodeCount }: { sliceKey: string; nodeCount: number }) {
    const fittedRef = useRef(false)
    const { fitView } = useReactFlow()
    useEffect(() => {
        fittedRef.current = false
    }, [sliceKey, nodeCount])
    useEffect(() => {
        if (fittedRef.current) return
        fittedRef.current = true
        const raf = requestAnimationFrame(() => fitView({ duration: 400, padding: 0.18 }))
        return () => cancelAnimationFrame(raf)
    }, [fitView, sliceKey, nodeCount])
    return null
}

function SelectedNodeFitView({ selectedNodeId, sliceKey }: { selectedNodeId: string | null; sliceKey: string }) {
    const { getNode, setCenter } = useReactFlow()
    useEffect(() => {
        if (!selectedNodeId) return
        const timeout = window.setTimeout(() => {
            const node = getNode(selectedNodeId)
            if (!node) return
            const width = typeof node.width === 'number' ? node.width : Number(node.style?.width ?? 240)
            const height = typeof node.height === 'number' ? node.height : Number(node.style?.height ?? 120)
            setCenter(node.position.x + width / 2, node.position.y + height / 2, { zoom: 1, duration: 450 })
        }, 140)
        return () => window.clearTimeout(timeout)
    }, [getNode, selectedNodeId, setCenter, sliceKey])
    return null
}
