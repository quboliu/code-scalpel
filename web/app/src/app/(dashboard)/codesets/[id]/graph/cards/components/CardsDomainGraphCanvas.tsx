import { useCallback, useEffect, useMemo, useState } from 'react'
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
    buildCardsDomainDetail,
    buildCardsDomainOverview,
    filterCardsDomainSlice,
    type CardsDomainSlice,
    type CardsDomainFlowEdge,
    type CardsDomainFlowNode,
} from '../lib/cardsDomainGraph'
import { layoutCardsDomainSlice, type CardsDomainLayoutMode } from '../lib/cardsDomainElkLayout'
import type { CardsFilterState } from '../lib/cardsViewTypes'
import type { CardsLocale } from '../lib/locales'
import { cardsDomainNodeTypes } from './CardsDomainNodes'

export function CardsDomainGraphCanvas({
    model,
    locale,
    filters,
    selectedNodeId,
    onReveal,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    filters: CardsFilterState
    selectedNodeId: string | null
    onReveal: (nodeId: string) => void
}) {
    const [activeDomainId, setActiveDomainId] = useState<string | null>(null)
    const activeLayer = useMemo(
        () => activeDomainId ? model.layers.find((layer) => layer.id === activeDomainId) ?? null : null,
        [activeDomainId, model.layers],
    )
    const slice = useMemo(() => {
        if (activeLayer) return buildCardsDomainDetail(activeLayer, locale)
        return buildCardsDomainOverview(model, locale)
    }, [activeLayer, locale, model])
    const layoutMode: CardsDomainLayoutMode = activeLayer ? 'detail' : 'overview'
    const filteredSlice = useMemo(() => filterCardsDomainSlice(slice, filters, model), [filters, model, slice])
    const [layout, setLayout] = useState<CardsDomainSlice | null>(null)

    useEffect(() => {
        let cancelled = false
        setLayout(null)
        layoutCardsDomainSlice(filteredSlice, layoutMode)
            .then((nextLayout) => {
                if (!cancelled) setLayout(nextLayout)
            })
        return () => {
            cancelled = true
        }
    }, [filteredSlice, layoutMode])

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
            selected: selectedNodeId === node.data.sourceNodeId,
            onSelect: handleSelect,
            onOpenDomain: handleOpenDomain,
        },
    })), [handleOpenDomain, handleSelect, layout?.nodes, selectedNodeId])
    const displayEdges = layout?.edges ?? []

    return (
        <section className={styles.flowWrap}>
            {activeLayer && (
                <button type="button" className={styles.domainBackButton} onClick={() => setActiveDomainId(null)}>
                    {locale.domainView.backToDomains}
                </button>
            )}
            {layout ? (
                <ReactFlow<CardsDomainFlowNode, CardsDomainFlowEdge>
                    key={`${layoutMode}:${activeLayer?.id ?? 'overview'}:${interactiveNodes.length}`}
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
                <span>{activeLayer ? locale.domainView.domainDetail : locale.domainView.domainOverview}</span>
                <strong>{activeLayer?.title ?? `${model.layers.length} ${locale.common.layers}`}</strong>
            </div>
        </section>
    )
}
