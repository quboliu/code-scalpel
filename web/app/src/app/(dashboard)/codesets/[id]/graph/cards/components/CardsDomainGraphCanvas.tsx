import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    Background,
    BackgroundVariant,
    Controls,
    MiniMap,
    ReactFlow,
} from '@xyflow/react'

import styles from '../cards.module.css'
import type { CardsGraphModel } from '../lib/cardsModel'
import {
    buildCardsNativeDomainDetail,
    buildCardsNativeDomainOverview,
    buildCardsDomainDetail,
    buildCardsDomainOverview,
    cardsNativeDomainNodeSelected,
    cardsDomainRevealTargetForNode,
    filterCardsDomainSlice,
    isCardsDomainNodeSelected,
    type CardsDomainGraph,
    type CardsDomainSlice,
    type CardsDomainFlowEdge,
    type CardsDomainFlowNode,
} from '../lib/cardsDomainGraph'
import { layoutCardsDomainSliceWithIssues, type CardsDomainLayoutMode } from '../lib/cardsDomainElkLayout'
import type { CardsGraphIssue } from '../lib/cardsModel'
import type { CardsFilterState } from '../lib/cardsViewTypes'
import type { CardsLocale } from '../lib/locales'
import { cardsDomainNodeTypes } from './CardsDomainNodes'

export function CardsDomainGraphCanvas({
    model,
    locale,
    filters,
    selectedNodeId,
    nativeDomainGraph,
    onReveal,
    onLayoutIssues,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    filters: CardsFilterState
    selectedNodeId: string | null
    nativeDomainGraph?: CardsDomainGraph | null
    onReveal: (nodeId: string) => void
    onLayoutIssues?: (issues: CardsGraphIssue[]) => void
}) {
    const [activeDomainId, setActiveDomainId] = useState<string | null>(null)
    const lastAutoRevealNodeRef = useRef<string | null>(null)
    const revealTarget = useMemo(() => cardsDomainRevealTargetForNode(model, selectedNodeId), [model, selectedNodeId])
    const nativeActiveLayer = useMemo(
        () => activeDomainId && nativeDomainGraph
            ? nativeDomainGraph.layers.find((layer) => layer.id === activeDomainId) ?? null
            : null,
        [activeDomainId, nativeDomainGraph],
    )
    const activeLayer = useMemo(
        () => !nativeDomainGraph && activeDomainId ? model.layers.find((layer) => layer.id === activeDomainId) ?? null : null,
        [activeDomainId, model.layers, nativeDomainGraph],
    )
    const slice = useMemo(() => {
        if (nativeDomainGraph) {
            if (activeDomainId && nativeActiveLayer) return buildCardsNativeDomainDetail(nativeDomainGraph, activeDomainId)
            return buildCardsNativeDomainOverview(nativeDomainGraph)
        }
        if (activeLayer) {
            const pinOptions = revealTarget?.layerId === activeLayer.id
                ? { pinnedPackageId: revealTarget.packageId, pinnedFileId: revealTarget.fileId }
                : undefined
            return buildCardsDomainDetail(activeLayer, locale, pinOptions)
        }
        return buildCardsDomainOverview(model, locale)
    }, [activeDomainId, activeLayer, locale, model, nativeActiveLayer, nativeDomainGraph, revealTarget?.fileId, revealTarget?.layerId, revealTarget?.packageId])
    const layoutMode: CardsDomainLayoutMode = activeLayer || nativeActiveLayer ? 'detail' : 'overview'
    const filteredSlice = useMemo(
        () => nativeDomainGraph ? slice : filterCardsDomainSlice(slice, filters, model),
        [filters, model, nativeDomainGraph, slice],
    )
    const useStaticNativeLayout = Boolean(nativeDomainGraph && (layoutMode === 'overview' || filteredSlice.nodes.length > 120))
    const [layout, setLayout] = useState<CardsDomainSlice | null>(null)

    useEffect(() => {
        if (!selectedNodeId) {
            lastAutoRevealNodeRef.current = null
            return
        }
        if (nativeDomainGraph) {
            const domainId = nativeDomainIdForSelection(nativeDomainGraph, selectedNodeId)
            if (!domainId) return
            if (lastAutoRevealNodeRef.current === selectedNodeId) return
            const selectedNode = nativeDomainGraph.nodeById.get(selectedNodeId)
            if (selectedNode?.data.kind !== 'domain') setActiveDomainId(domainId)
            lastAutoRevealNodeRef.current = selectedNodeId
            return
        }
        if (!revealTarget?.layerId) return
        if (lastAutoRevealNodeRef.current === selectedNodeId) return
        setActiveDomainId(revealTarget.layerId)
        lastAutoRevealNodeRef.current = selectedNodeId
    }, [nativeDomainGraph, revealTarget?.layerId, selectedNodeId])

    useEffect(() => {
        let cancelled = false
        setLayout(null)
        if (useStaticNativeLayout) {
            setLayout(filteredSlice)
            return () => {
                cancelled = true
            }
        }
        layoutCardsDomainSliceWithIssues(filteredSlice, layoutMode)
            .then((result) => {
                if (cancelled) return
                if (result.issues.length > 0) onLayoutIssues?.(result.issues)
                setLayout(result.slice)
            })
        return () => {
            cancelled = true
        }
    }, [filteredSlice, layoutMode, onLayoutIssues, useStaticNativeLayout])

    const handleSelect = useCallback((nodeId: string) => {
        onReveal(nodeId)
    }, [onReveal])

    const handleOpenDomain = useCallback((domainId: string, sourceNodeId: string) => {
        onReveal(sourceNodeId)
        setActiveDomainId(domainId)
    }, [onReveal])

    const interactiveNodes = useMemo<CardsDomainFlowNode[]>(() => (layout?.nodes ?? []).map((node) => ({
        ...node,
        data: {
            ...node.data,
            selected: nativeDomainGraph
                ? cardsNativeDomainNodeSelected(node, selectedNodeId)
                : isCardsDomainNodeSelected(node, model, selectedNodeId),
            onSelect: handleSelect,
            onOpenDomain: handleOpenDomain,
        },
    })), [handleOpenDomain, handleSelect, layout?.nodes, model, nativeDomainGraph, selectedNodeId])
    const displayEdges = layout?.edges ?? []
    const activeTitle = nativeActiveLayer?.name ?? activeLayer?.title
    const overviewCount = nativeDomainGraph
        ? `${nativeDomainGraph.stats.domains} ${locale.common.nodes}`
        : `${model.layers.length} ${locale.common.layers}`

    return (
        <section className={styles.flowWrap}>
            {(activeLayer || nativeActiveLayer) && (
                <button type="button" className={styles.domainBackButton} onClick={() => setActiveDomainId(null)}>
                    {locale.domainView.backToDomains}
                </button>
            )}
            {layout ? (
                <ReactFlow<CardsDomainFlowNode, CardsDomainFlowEdge>
                    key={`${nativeDomainGraph ? 'native' : 'projected'}:${layoutMode}:${activeDomainId ?? 'overview'}:${interactiveNodes.length}`}
                    nodes={interactiveNodes}
                    edges={displayEdges}
                    nodeTypes={cardsDomainNodeTypes}
                    nodesDraggable={false}
                    nodesConnectable={false}
                    edgesFocusable={false}
                    edgesReconnectable={false}
                    fitView
                    fitViewOptions={{ padding: 0.2, minZoom: 0.08, maxZoom: 1.05 }}
                    minZoom={0.05}
                    maxZoom={2}
                    colorMode="dark"
                    proOptions={{ hideAttribution: true }}
                >
                    <Background variant={BackgroundVariant.Dots} color="rgba(212,165,116,0.15)" gap={20} size={1} />
                    <Controls />
                    <MiniMap
                        nodeColor={(node) => (node.data as CardsDomainFlowNode['data']).accent || '#d4a574'}
                        maskColor="rgba(10,10,10,0.72)"
                        className={styles.minimap}
                    />
                </ReactFlow>
            ) : (
                <div className={styles.graphLoadingOverlay}>
                    <span>{locale.common.loading}</span>
                </div>
            )}
            <div className={styles.domainModeBadge}>
                <span>{activeLayer || nativeActiveLayer ? locale.domainView.domainDetail : locale.domainView.domainOverview}</span>
                <strong>{activeTitle ?? overviewCount}</strong>
            </div>
        </section>
    )
}

function nativeDomainIdForSelection(graph: CardsDomainGraph, nodeId: string): string | null {
    const directNode = graph.nodeById.get(nodeId)
    const node = directNode ?? graph.nodes.find((candidate) => candidate.data.sourceNodeId === nodeId)
    if (!node) return null
    if (node.data.kind === 'domain') return node.id
    const layer = graph.layers.find((candidate) => candidate.nodeIds.includes(node.id))
    return layer?.id ?? null
}
