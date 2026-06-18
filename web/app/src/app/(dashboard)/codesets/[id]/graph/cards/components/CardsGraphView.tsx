'use client'

import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { ReactFlowProvider, useReactFlow, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import styles from '../cards.module.css'
import { CardsCodeViewer } from './CardsCodeViewer'
import { CardsGraphCanvas } from './CardsGraphCanvas'
import { CardsHeader } from './CardsHeader'
import { CardsOnboardingOverlay } from './CardsOnboardingOverlay'
import { CardsPathFinderModal } from './CardsPathFinderModal'
import { CardsSearchBar } from './CardsSearchBar'
import { InfoPanel, ProjectOverviewPanel } from './CardsInfoPanels'
import { useCardsCodeViewer } from './hooks/useCardsCodeViewer'
import { useCardsFilters } from './hooks/useCardsFilters'
import { useCardsKeyboardShortcuts } from './hooks/useCardsKeyboardShortcuts'
import { useCardsNavigation } from './hooks/useCardsNavigation'
import { useCardsOnboarding } from './hooks/useCardsOnboarding'
import { useCardsPathFinder } from './hooks/useCardsPathFinder'
import { useCardsSearch } from './hooks/useCardsSearch'
import { useCardsTour } from './hooks/useCardsTour'
import {
    type CardsFlowEdge,
    type CardsFlowNode,
    type CardsGraphModel,
    type CardsNodeData,
} from '../lib/cardsModel'
import type { CardsLocale, CardsLocaleCode } from '../lib/locales'
import {
    buildAdjacency,
    buildSearchHits,
    buildSearchResults,
    buildVisibleEdges,
    decorateEdge,
    expandedSymbolPosition,
    isEdgeAllowedByFilters,
    isNodeAllowedByFilters,
    isNodeVisibleInPackageDetail,
    localSelectedEdges,
    localSelectedNodes,
} from '../lib/cardsVisibleGraph'
import { localizedNodeData } from '../lib/cardsNodeLocalization'

interface Props {
    projectId: string
    model: CardsGraphModel
    locale: CardsLocale
    localeCode: CardsLocaleCode
    onLocaleChange: (localeCode: CardsLocaleCode) => void
    viewSwitch?: ReactNode
}

export default function CardsGraphView(props: Props) {
    return (
        <ReactFlowProvider>
            <CardsGraphViewInner {...props} />
        </ReactFlowProvider>
    )
}

function CardsGraphViewInner({ projectId, model, locale, localeCode, onLocaleChange, viewSwitch }: Props) {
    const { fitView } = useReactFlow()
    const {
        selectedNodeId,
        activeLayerId,
        activePackageId,
        activeLayer,
        activePackage,
        sliceKey,
        expandedFileIds,
        selectedSelection,
        clearSelection,
        showProjectOverview,
        showLayerOverview,
        focusProjectNode,
        goBack,
        revealSelection,
        revealNode,
        onNodeClick,
    } = useCardsNavigation(model)
    const {
        query,
        setQuery,
        searchMode,
        setSearchMode,
        searchOpen,
        setSearchOpen,
        closeSearch,
    } = useCardsSearch()
    const {
        pathFinderOpen,
        pathFinderNodeIds,
        pathFinderEdgeIds,
        openPathFinder,
        closePathFinder,
        resetPathFinder,
        resetPathFinderView,
        setPathFinderResult,
    } = useCardsPathFinder()
    const {
        filters,
        filterPanelOpen,
        setFilterPanelOpen,
        availableEdgeTypes,
        hasActiveFilters,
        resetFilters,
        updateFilters,
        toggleNodeKindFilter,
        closeFilterPanel,
    } = useCardsFilters(model, resetPathFinder)
    const {
        codeViewerSelection,
        codeViewerExpanded,
        openCodeViewer,
        closeCodeViewer,
        expandCodeViewer,
        collapseCodeViewer,
    } = useCardsCodeViewer()
    const {
        showOnboarding,
        openOnboarding,
        dismissOnboarding,
    } = useCardsOnboarding()
    const { tourActive, tourIndex, goTourStep, endTour } = useCardsTour(model, focusProjectNode)

    useCardsKeyboardShortcuts({
        filterPanelOpen,
        closeFilterPanel,
        pathFinderOpen,
        closePathFinder,
        codeViewerExpanded,
        collapseCodeViewer,
        hasCodeViewerSelection: !!codeViewerSelection,
        closeCodeViewer,
        clearSelection,
        closeSearch,
        openOnboarding,
    })

    const graphSlice = useMemo(() => {
        if (activePackageId) return model.detailByPackage.get(activePackageId) ?? { nodes: [], edges: [] }
        if (activeLayerId) return model.packageOverviewByLayer.get(activeLayerId) ?? { nodes: [], edges: [] }
        return { nodes: model.overviewNodes, edges: model.overviewEdges }
    }, [activeLayerId, activePackageId, model.detailByPackage, model.overviewEdges, model.overviewNodes, model.packageOverviewByLayer])
    const q = query.trim().toLowerCase()
    const searchHits = useMemo(() => buildSearchHits(model, q, graphSlice.nodes), [graphSlice.nodes, model, q])
    const searchResults = useMemo(() => buildSearchResults(model, q, locale), [locale, model, q])
    const graphNodeById = useMemo(() => new Map(graphSlice.nodes.map((node) => [node.id, node])), [graphSlice.nodes])
    const viewLabel = activePackage
        ? locale.common.packageDetail
        : activeLayer
            ? locale.common.layerPackages
            : locale.common.projectOverviewView

    const baseNodes = useMemo(() => {
        return graphSlice.nodes.map((node) => {
            const kind = node.data.kind
            const selection = model.nodeToSelection.get(node.id)
            const visibleByFilter = isNodeAllowedByFilters(node, selection, filters, model)
            const visibleByContainer = isNodeVisibleInPackageDetail(node, selection, !!activePackageId, expandedFileIds)
            const isExpandedFile = selection?.kind === 'file' && expandedFileIds.has(selection.file.id)
            const position = selection?.kind === 'symbol' && selection.file && expandedFileIds.has(selection.file.id)
                ? expandedSymbolPosition(selection.symbol, selection.file, graphNodeById.get(selection.file.nodeId))
                : node.position
            const next: Node<CardsNodeData> = {
                ...node,
                position,
                hidden: !visibleByFilter || !visibleByContainer,
                selected: false,
                data: {
                    ...localizedNodeData(node, selection, locale, {
                        isExpanded: isExpandedFile,
                        isPackageDetail: !!activePackageId,
                    }),
                    isExpanded: isExpandedFile,
                    isSelected: false,
                    isNeighbor: false,
                    isSearchHit: false,
                    isPathHit: false,
                    isDimmed: false,
                },
            }
            return next
        })
    }, [activePackageId, expandedFileIds, filters, graphNodeById, graphSlice.nodes, locale, model])

    const visibleNodeIds = useMemo(() => new Set(baseNodes.filter((n) => !n.hidden).map((n) => n.id)), [baseNodes])
    useEffect(() => {
        if (selectedNodeId && !visibleNodeIds.has(selectedNodeId)) clearSelection()
    }, [clearSelection, selectedNodeId, visibleNodeIds])
    const edgeFilteredGraphEdges = useMemo(() => {
        return graphSlice.edges.filter((edge) => isEdgeAllowedByFilters(edge, filters))
    }, [filters, graphSlice.edges])
    const displayGraphEdges = useMemo(() => {
        return buildVisibleEdges(edgeFilteredGraphEdges, model, expandedFileIds, visibleNodeIds, !!activePackageId)
    }, [activePackageId, edgeFilteredGraphEdges, expandedFileIds, model, visibleNodeIds])
    const localAdjacency = useMemo(() => buildAdjacency(displayGraphEdges), [displayGraphEdges])
    const selectionNodes = useMemo(() => localSelectedNodes(localAdjacency.neighborsByNode, selectedNodeId), [localAdjacency.neighborsByNode, selectedNodeId])
    const selectionEdges = useMemo(() => localSelectedEdges(localAdjacency.edgeIdsByNode, selectedNodeId), [localAdjacency.edgeIdsByNode, selectedNodeId])
    const pathFinderCandidates = useMemo(() => baseNodes.filter((node) => !node.hidden), [baseNodes])

    const nodes = useMemo(() => {
        const hasSelection = !!selectedNodeId
        const hasSearch = q.length > 0
        return baseNodes.map((node) => {
            const kind = node.data.kind
            const isSelected = node.id === selectedNodeId
            const isNeighbor = !isSelected && selectionNodes.has(node.id)
            const isSearchHit = hasSearch && searchHits.has(node.id)
            const isPathHit = pathFinderNodeIds.has(node.id)
            const isSearchDimmed = hasSearch && !searchHits.has(node.id) && kind !== 'package'
            const isSelectionDimmed = hasSelection && !selectionNodes.has(node.id)
            return {
                ...node,
                selected: isSelected,
                data: {
                    ...node.data,
                    isSelected,
                    isNeighbor,
                    isSearchHit,
                    isPathHit,
                    isDimmed: isSearchDimmed || isSelectionDimmed,
                },
            }
        })
    }, [baseNodes, pathFinderNodeIds, q.length, searchHits, selectedNodeId, selectionNodes])

    const edges = useMemo(() => {
        const hasSelection = !!selectedNodeId
        return displayGraphEdges.map((edge) => decorateEdge(edge, hasSelection, selectionEdges.has(edge.id), pathFinderEdgeIds.has(edge.id)))
    }, [displayGraphEdges, pathFinderEdgeIds, selectedNodeId, selectionEdges])

    const onPaneClick = useCallback(() => clearSelection(), [clearSelection])

    const fitCurrentView = useCallback(() => {
        fitView({ duration: 450, padding: 0.18 })
    }, [fitView])

    const toggleTheme = useCallback(() => {
        document.documentElement.classList.toggle('ua-cards-alt-theme')
    }, [])

    const exportGraph = useCallback(() => {
        const payload = {
            stats: model.stats,
            layers: model.layers.map((layer) => ({
                id: layer.id,
                packages: layer.packageCount,
                files: layer.fileCount,
                symbols: layer.symbolCount,
            })),
        }
        const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
        const link = document.createElement('a')
        link.href = url
        link.download = 'code-scalpel-cards-overview.json'
        link.click()
        URL.revokeObjectURL(url)
    }, [model.layers, model.stats])

    useEffect(() => {
        resetPathFinderView()
    }, [resetPathFinderView, sliceKey])

    return (
        <div className={`${styles.uaRoot} ${styles.noiseOverlay}`}>
            <CardsHeader
                model={model}
                locale={locale}
                localeCode={localeCode}
                viewSwitch={viewSwitch}
                activeLayer={activeLayer}
                activePackage={activePackage}
                tourActive={tourActive}
                tourIndex={tourIndex}
                filters={filters}
                availableEdgeTypes={availableEdgeTypes}
                filterPanelOpen={filterPanelOpen}
                hasActiveFilters={hasActiveFilters}
                onOverview={showProjectOverview}
                onLearn={goTourStep}
                onBack={goBack}
                onFitView={fitCurrentView}
                onClearSelection={clearSelection}
                onToggleNodeKind={toggleNodeKindFilter}
                onFilterPanelOpenChange={setFilterPanelOpen}
                onFilterUpdate={updateFilters}
                onFilterReset={resetFilters}
                onExport={exportGraph}
                onOpenPathFinder={openPathFinder}
                onLocaleChange={onLocaleChange}
                onToggleTheme={toggleTheme}
                onOpenHelp={openOnboarding}
            />

            <CardsSearchBar
                locale={locale}
                query={query}
                setQuery={setQuery}
                open={searchOpen}
                setOpen={setSearchOpen}
                mode={searchMode}
                setMode={setSearchMode}
                results={searchResults}
                onReveal={(result) => {
                    revealSelection(result.selection, result.nodeId)
                    closeSearch()
                }}
            />

            <main className={styles.main}>
                <CardsGraphCanvas
                    nodes={nodes as CardsFlowNode[]}
                    edges={edges as CardsFlowEdge[]}
                    locale={locale}
                    activeLayer={activeLayer}
                    activePackage={activePackage}
                    sliceKey={sliceKey}
                    nodeCount={graphSlice.nodes.length}
                    selectedNodeId={selectedNodeId}
                    viewLabel={viewLabel}
                    selectedEdgeCount={selectionEdges.size}
                    displayEdgeCount={displayGraphEdges.length}
                    tourActive={tourActive}
                    tourLayerTitle={model.layers[tourIndex]?.title}
                    onNodeClick={onNodeClick}
                    onPaneClick={onPaneClick}
                    onProjectOverview={showProjectOverview}
                    onLayerOverview={showLayerOverview}
                    onTourPrevious={() => goTourStep(tourIndex - 1)}
                    onTourNext={() => goTourStep(tourIndex + 1)}
                    onTourEnd={endTour}
                />

                <aside className={styles.sidebar}>
                    {selectedSelection
                        ? <InfoPanel selection={selectedSelection} model={model} locale={locale} onPick={revealNode} onOpenCode={openCodeViewer} />
                        : (
                            <ProjectOverviewPanel
                                model={model}
                                locale={locale}
                                activeLayerId={activeLayerId}
                                tourActive={tourActive}
                                tourIndex={tourIndex}
                                onStartTour={() => goTourStep(0)}
                                onTourStep={goTourStep}
                                onReveal={revealNode}
                            />
                        )}
                </aside>
            </main>
            {codeViewerSelection && !codeViewerExpanded && (
                <div className={styles.codeViewerDock}>
                    <CardsCodeViewer
                        projectId={projectId}
                        selection={codeViewerSelection}
                        locale={locale}
                        onClose={closeCodeViewer}
                        onExpand={expandCodeViewer}
                    />
                </div>
            )}
            {codeViewerSelection && codeViewerExpanded && (
                <div className={styles.codeViewerBackdrop} onMouseDown={collapseCodeViewer}>
                    <div className={styles.codeViewerModal} onMouseDown={(event) => event.stopPropagation()}>
                        <CardsCodeViewer
                            projectId={projectId}
                            selection={codeViewerSelection}
                            locale={locale}
                            presentation="modal"
                            onClose={collapseCodeViewer}
                        />
                    </div>
                </div>
            )}
            {pathFinderOpen && (
                <CardsPathFinderModal
                    nodes={pathFinderCandidates}
                    edges={displayGraphEdges}
                    locale={locale}
                    selectedNodeId={selectedNodeId}
                    onClose={closePathFinder}
                    onReveal={revealNode}
                    onResult={setPathFinderResult}
                />
            )}
            {showOnboarding && (
                <CardsOnboardingOverlay
                    locale={locale}
                    onDismiss={dismissOnboarding}
                />
            )}
        </div>
    )
}
