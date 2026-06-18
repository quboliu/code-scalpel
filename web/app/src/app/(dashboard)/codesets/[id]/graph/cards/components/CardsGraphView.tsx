'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ReactFlowProvider, useReactFlow, type Node, type NodeMouseHandler } from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import styles from '../cards.module.css'
import { CardsCodeViewer } from './CardsCodeViewer'
import { CardsGraphCanvas } from './CardsGraphCanvas'
import { CardsHeader } from './CardsHeader'
import { CardsOnboardingOverlay } from './CardsOnboardingOverlay'
import { CardsPathFinderModal } from './CardsPathFinderModal'
import { CardsSearchBar } from './CardsSearchBar'
import { InfoPanel, ProjectOverviewPanel } from './CardsInfoPanels'
import {
    type CardsFlowEdge,
    type CardsFlowNode,
    type CardsGraphModel,
    type CardsNodeData,
    type CardsSelection,
} from '../lib/cardsModel'
import type { CardsLocale, CardsLocaleCode } from '../lib/locales'
import {
    allEdgeTypes,
    areFiltersActive,
    buildAdjacency,
    buildSearchHits,
    buildSearchResults,
    buildVisibleEdges,
    createInitialFilterState,
    decorateEdge,
    expandedSymbolPosition,
    isEdgeAllowedByFilters,
    isNodeAllowedByFilters,
    isNodeVisibleInPackageDetail,
    localSelectedEdges,
    localSelectedNodes,
} from '../lib/cardsVisibleGraph'
import {
    EMPTY_FILE_IDS,
    type CardsFilterState,
    type CardsSearchResult,
    type CodeViewerSelection,
    type PathFinderResult,
    type SearchMode,
} from '../lib/cardsViewTypes'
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
    const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
    const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
    const [activePackageId, setActivePackageId] = useState<string | null>(null)
    const [query, setQuery] = useState('')
    const [searchMode, setSearchMode] = useState<SearchMode>('fuzzy')
    const [searchOpen, setSearchOpen] = useState(false)
    const [filters, setFilters] = useState<CardsFilterState>(() => createInitialFilterState(model))
    const [filterPanelOpen, setFilterPanelOpen] = useState(false)
    const [showOnboarding, setShowOnboarding] = useState(false)
    const [tourActive, setTourActive] = useState(false)
    const [tourIndex, setTourIndex] = useState(0)
    const [expandedFileIdsByPackage, setExpandedFileIdsByPackage] = useState<Map<string, Set<string>>>(() => new Map())
    const [codeViewerSelection, setCodeViewerSelection] = useState<CodeViewerSelection | null>(null)
    const [codeViewerExpanded, setCodeViewerExpanded] = useState(false)
    const [pathFinderOpen, setPathFinderOpen] = useState(false)
    const [pathFinderResult, setPathFinderResult] = useState<PathFinderResult | null>(null)
    const { fitView } = useReactFlow()
    const activeLayer = activeLayerId ? model.layers.find((layer) => layer.id === activeLayerId) ?? null : null
    const activePackage = activePackageId ? model.packages.find((pkg) => pkg.id === activePackageId) ?? null : null
    const sliceKey = activePackageId ?? activeLayerId ?? 'overview'
    const availableEdgeTypes = useMemo(() => allEdgeTypes(model), [model])
    const expandedFileIds = useMemo(() => activePackageId ? expandedFileIdsByPackage.get(activePackageId) ?? EMPTY_FILE_IDS : EMPTY_FILE_IDS, [activePackageId, expandedFileIdsByPackage])
    const graphSlice = useMemo(() => {
        if (activePackageId) return model.detailByPackage.get(activePackageId) ?? { nodes: [], edges: [] }
        if (activeLayerId) return model.packageOverviewByLayer.get(activeLayerId) ?? { nodes: [], edges: [] }
        return { nodes: model.overviewNodes, edges: model.overviewEdges }
    }, [activeLayerId, activePackageId, model.detailByPackage, model.overviewEdges, model.overviewNodes, model.packageOverviewByLayer])
    const selectedSelection = selectedNodeId ? model.nodeToSelection.get(selectedNodeId) ?? null : null
    const q = query.trim().toLowerCase()
    const searchHits = useMemo(() => buildSearchHits(model, q, graphSlice.nodes), [graphSlice.nodes, model, q])
    const searchResults = useMemo(() => buildSearchResults(model, q, locale), [locale, model, q])
    const graphNodeById = useMemo(() => new Map(graphSlice.nodes.map((node) => [node.id, node])), [graphSlice.nodes])
    const viewLabel = activePackage
        ? locale.common.packageDetail
        : activeLayer
            ? locale.common.layerPackages
            : locale.common.projectOverviewView

    const setFileExpanded = useCallback((packageId: string, fileId: string, expanded: boolean) => {
        setExpandedFileIdsByPackage((current) => {
            const next = new Map(current)
            const packageSet = new Set(next.get(packageId) ?? [])
            if (expanded) packageSet.add(fileId)
            else packageSet.delete(fileId)
            if (packageSet.size > 0) next.set(packageId, packageSet)
            else next.delete(packageId)
            return next
        })
    }, [])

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
        if (selectedNodeId && !visibleNodeIds.has(selectedNodeId)) setSelectedNodeId(null)
    }, [selectedNodeId, visibleNodeIds])
    const edgeFilteredGraphEdges = useMemo(() => {
        return graphSlice.edges.filter((edge) => isEdgeAllowedByFilters(edge, filters))
    }, [filters, graphSlice.edges])
    const displayGraphEdges = useMemo(() => {
        return buildVisibleEdges(edgeFilteredGraphEdges, model, expandedFileIds, visibleNodeIds, !!activePackageId)
    }, [activePackageId, edgeFilteredGraphEdges, expandedFileIds, model, visibleNodeIds])
    const localAdjacency = useMemo(() => buildAdjacency(displayGraphEdges), [displayGraphEdges])
    const selectionNodes = useMemo(() => localSelectedNodes(localAdjacency.neighborsByNode, selectedNodeId), [localAdjacency.neighborsByNode, selectedNodeId])
    const selectionEdges = useMemo(() => localSelectedEdges(localAdjacency.edgeIdsByNode, selectedNodeId), [localAdjacency.edgeIdsByNode, selectedNodeId])
    const pathFinderNodeIds = useMemo(() => new Set(pathFinderResult?.nodeIds ?? []), [pathFinderResult])
    const pathFinderEdgeIds = useMemo(() => new Set(pathFinderResult?.edgeIds ?? []), [pathFinderResult])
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

    const onNodeClick = useCallback<NodeMouseHandler<CardsFlowNode>>((_, node) => {
        const selection = model.nodeToSelection.get(node.id)
        if (!activeLayerId && !activePackageId && selection?.kind === 'layer') {
            setActiveLayerId(selection.id)
            setActivePackageId(null)
            setSelectedNodeId(null)
            return
        }
        if (!activePackageId && selection?.kind === 'package') {
            const layer = model.layerByPackage.get(selection.id)
            if (layer) setActiveLayerId(layer.id)
            setActivePackageId(selection.id)
            setSelectedNodeId(null)
            return
        }
        if (activePackageId && selection?.kind === 'file') {
            setFileExpanded(selection.file.packageId, selection.file.id, !expandedFileIds.has(selection.file.id))
            setSelectedNodeId(node.id)
            return
        }
        if (activePackageId && selection?.kind === 'symbol' && selection.file) {
            setFileExpanded(selection.file.packageId, selection.file.id, true)
        }
        setSelectedNodeId((current) => current === node.id ? null : node.id)
    }, [activeLayerId, activePackageId, expandedFileIds, model.layerByPackage, model.nodeToSelection, setFileExpanded])

    const onPaneClick = useCallback(() => setSelectedNodeId(null), [])
    const goBack = useCallback(() => {
        if (activePackageId) {
            setActivePackageId(null)
        } else if (activeLayerId) {
            setActiveLayerId(null)
        }
        setSelectedNodeId(null)
    }, [activeLayerId, activePackageId])

    const revealSelection = useCallback((selection: CardsSelection, nodeId = selection.nodeId) => {
        if (selection.kind === 'layer') {
            setActiveLayerId(null)
            setActivePackageId(null)
            setSelectedNodeId(nodeId)
        } else if (selection.kind === 'package') {
            const layer = model.layerByPackage.get(selection.id)
            setActiveLayerId(layer?.id ?? null)
            setActivePackageId(null)
            setSelectedNodeId(nodeId)
        } else if (selection.kind === 'file') {
            const layer = selection.pkg ? model.layerByPackage.get(selection.pkg.id) : model.layerByPackage.get(selection.file.packageId)
            setActiveLayerId(layer?.id ?? null)
            setActivePackageId(selection.file.packageId)
            setFileExpanded(selection.file.packageId, selection.file.id, true)
            setSelectedNodeId(nodeId)
        } else {
            const layer = selection.pkg ? model.layerByPackage.get(selection.pkg.id) : selection.file ? model.layerByPackage.get(selection.file.packageId) : null
            setActiveLayerId(layer?.id ?? null)
            setActivePackageId(selection.file?.packageId ?? selection.pkg?.id ?? null)
            if (selection.file) setFileExpanded(selection.file.packageId, selection.file.id, true)
            setSelectedNodeId(nodeId)
        }
        setSearchOpen(false)
    }, [model.layerByPackage, setFileExpanded])

    const revealNode = useCallback((nodeId: string) => {
        const selection = model.nodeToSelection.get(nodeId)
        if (selection) revealSelection(selection, nodeId)
        else setSelectedNodeId(nodeId)
    }, [model.nodeToSelection, revealSelection])

    const openCodeViewer = useCallback((selection: CardsSelection) => {
        if (selection.kind === 'file') {
            setCodeViewerSelection({ kind: 'file', file: selection.file })
            setCodeViewerExpanded(false)
        } else if (selection.kind === 'symbol') {
            setCodeViewerSelection({ kind: 'symbol', symbol: selection.symbol, file: selection.file })
            setCodeViewerExpanded(false)
        }
    }, [])

    const closeCodeViewer = useCallback(() => {
        setCodeViewerSelection(null)
        setCodeViewerExpanded(false)
    }, [])

    const resetFilters = useCallback(() => {
        setFilters(createInitialFilterState(model))
        setPathFinderResult(null)
    }, [model])

    const updateFilters = useCallback((next: (current: CardsFilterState) => CardsFilterState) => {
        setFilters((current) => next(current))
        setPathFinderResult(null)
    }, [])

    const hasActiveFilters = useMemo(() => areFiltersActive(filters, model), [filters, model])

    const showProjectOverview = useCallback(() => {
        setActiveLayerId(null)
        setActivePackageId(null)
        setSelectedNodeId(null)
    }, [])

    const showLayerOverview = useCallback(() => {
        setActivePackageId(null)
    }, [])

    const toggleNodeKindFilter = useCallback((kind: keyof CardsFilterState['nodeKinds']) => {
        updateFilters((current) => ({
            ...current,
            nodeKinds: { ...current.nodeKinds, [kind]: !current.nodeKinds[kind] },
        }))
    }, [updateFilters])

    const fitCurrentView = useCallback(() => {
        fitView({ duration: 450, padding: 0.18 })
    }, [fitView])

    const toggleTheme = useCallback(() => {
        document.documentElement.classList.toggle('ua-cards-alt-theme')
    }, [])

    const goTourStep = useCallback((index: number) => {
        if (model.layers.length === 0) return
        const nextIndex = (index + model.layers.length) % model.layers.length
        setTourActive(true)
        setTourIndex(nextIndex)
        const layer = model.layers[nextIndex]
        setActiveLayerId(null)
        setActivePackageId(null)
        setSelectedNodeId(layer.nodeId)
    }, [model.layers])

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
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                if (filterPanelOpen) {
                    setFilterPanelOpen(false)
                } else if (pathFinderOpen) {
                    setPathFinderOpen(false)
                    setPathFinderResult(null)
                } else if (codeViewerExpanded) {
                    setCodeViewerExpanded(false)
                } else if (codeViewerSelection) {
                    closeCodeViewer()
                } else {
                    setSelectedNodeId(null)
                }
                setSearchOpen(false)
            }
            if (event.key === '?') setShowOnboarding(true)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [closeCodeViewer, codeViewerExpanded, codeViewerSelection, filterPanelOpen, pathFinderOpen])

    useEffect(() => {
        setPathFinderResult(null)
        setPathFinderOpen(false)
    }, [sliceKey])

    useEffect(() => {
        if (typeof window === 'undefined') return
        if (window.localStorage.getItem('ua-cards-onboarding-dismissed') !== '1') {
            setShowOnboarding(true)
        }
    }, [])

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
                onClearSelection={() => setSelectedNodeId(null)}
                onToggleNodeKind={toggleNodeKindFilter}
                onFilterPanelOpenChange={setFilterPanelOpen}
                onFilterUpdate={updateFilters}
                onFilterReset={resetFilters}
                onExport={exportGraph}
                onOpenPathFinder={() => setPathFinderOpen(true)}
                onLocaleChange={onLocaleChange}
                onToggleTheme={toggleTheme}
                onOpenHelp={() => setShowOnboarding(true)}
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
                onReveal={(result) => revealSelection(result.selection, result.nodeId)}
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
                    onTourEnd={() => setTourActive(false)}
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
                        onExpand={() => setCodeViewerExpanded(true)}
                    />
                </div>
            )}
            {codeViewerSelection && codeViewerExpanded && (
                <div className={styles.codeViewerBackdrop} onMouseDown={() => setCodeViewerExpanded(false)}>
                    <div className={styles.codeViewerModal} onMouseDown={(event) => event.stopPropagation()}>
                        <CardsCodeViewer
                            projectId={projectId}
                            selection={codeViewerSelection}
                            locale={locale}
                            presentation="modal"
                            onClose={() => setCodeViewerExpanded(false)}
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
                    onClose={() => {
                        setPathFinderOpen(false)
                        setPathFinderResult(null)
                    }}
                    onReveal={revealNode}
                    onResult={setPathFinderResult}
                />
            )}
            {showOnboarding && (
                <CardsOnboardingOverlay
                    locale={locale}
                    onDismiss={(remember) => {
                        if (remember && typeof window !== 'undefined') window.localStorage.setItem('ua-cards-onboarding-dismissed', '1')
                        setShowOnboarding(false)
                    }}
                />
            )}
        </div>
    )
}
