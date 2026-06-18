'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
    Background,
    BackgroundVariant,
    Controls,
    MiniMap,
    ReactFlow,
    ReactFlowProvider,
    useReactFlow,
    type Edge,
    type Node,
    type NodeMouseHandler,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
    ArrowLeft,
    Box,
    Braces,
    CircleHelp,
    Code2,
    Download,
    FileCode2,
    Filter,
    GitBranch,
    GitCompare,
    Languages,
    Maximize2,
    Moon,
    Route,
    Search,
    SlidersHorizontal,
    Sparkles,
    X,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'

import styles from '../cards.module.css'
import { cardsNodeTypes } from './CardsNodes'
import { api } from '@/lib/api'
import {
    packageCohesion,
    type CardsRelation,
    type CardsEdgeData,
    type CardsFile,
    type CardsFlowEdge,
    type CardsFlowNode,
    type CardsGraphModel,
    type CardsNodeData,
    type CardsNodeKind,
    type CardsSelection,
    type CardsSymbol,
} from '../lib/cardsModel'
import type { CardsLocale, CardsLocaleCode } from '../lib/locales'

interface Props {
    projectId: string
    model: CardsGraphModel
    locale: CardsLocale
    localeCode: CardsLocaleCode
    onLocaleChange: (localeCode: CardsLocaleCode) => void
    viewSwitch?: ReactNode
}

type SearchMode = 'fuzzy' | 'semantic'
type CardsComplexity = 'simple' | 'moderate' | 'complex'

type CardsSearchResult = {
    nodeId: string
    label: string
    type: string
    detail: string
    relevance: number
    selection: CardsSelection
}

type CodeViewerSelection =
    | { kind: 'file'; file: Extract<CardsSelection, { kind: 'file' }>['file'] }
    | { kind: 'symbol'; symbol: Extract<CardsSelection, { kind: 'symbol' }>['symbol']; file?: Extract<CardsSelection, { kind: 'symbol' }>['file'] }

type PathFinderResult = {
    nodeIds: string[]
    edgeIds: string[]
}

type CardsFilterState = {
    nodeKinds: Record<CardsNodeKind, boolean>
    complexities: Record<CardsComplexity, boolean>
    layerIds: Set<string>
    edgeTypes: Record<string, boolean>
}

const INITIAL_NODE_KIND_FILTERS: Record<CardsNodeKind, boolean> = {
    package: true,
    file: true,
    symbol: true,
}
const INITIAL_COMPLEXITY_FILTERS: Record<CardsComplexity, boolean> = {
    simple: true,
    moderate: true,
    complex: true,
}
const EMPTY_FILE_IDS = new Set<string>()
const FILE_CARD_W = 220
const FILE_CARD_H = 112
const SYMBOL_CARD_W = 220
const SYMBOL_CARD_H = 104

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
            <header className={styles.header}>
                <div className={styles.brandBlock}>
                    <div className={styles.brandTitle}>{activePackage?.title ?? activeLayer?.title ?? locale.common.appName}</div>
                    <div className={styles.brandSubtitle}>
                        {activePackage
                            ? `${activePackage.files.length} ${locale.common.files} · ${activePackage.files.reduce((sum, file) => sum + file.symbolCount, 0)} ${locale.common.symbols}`
                            : activeLayer
                                ? `${activeLayer.packageCount} ${locale.common.packages} · ${activeLayer.fileCount} ${locale.common.files} · ${activeLayer.symbolCount} ${locale.common.symbols}`
                            : `${model.stats.packages} ${locale.common.packages} · ${model.stats.files} ${locale.common.files} · ${model.stats.renderedSymbols}/${model.stats.symbols} ${locale.common.symbols}`}
                    </div>
                </div>
                {viewSwitch && <div className={styles.viewSwitchSlot}>{viewSwitch}</div>}
                <nav className={styles.primaryTabs}>
                    <button type="button" className={styles.primaryTabActive} onClick={() => {
                        setActiveLayerId(null)
                        setActivePackageId(null)
                        setSelectedNodeId(null)
                    }}>
                        {locale.common.overview}
                    </button>
                    <button type="button" className={tourActive ? styles.primaryTabActive : styles.primaryTab} onClick={() => goTourStep(tourIndex)}>
                        {locale.common.learn}
                    </button>
                    <button type="button" className={activePackage ? styles.primaryTabActive : styles.primaryTab} onClick={() => fitView({ duration: 450, padding: 0.18 })}>
                        {locale.common.deepDive}
                    </button>
                </nav>
                {(activeLayer || activePackage) && (
                    <button type="button" className={styles.headerButton} onClick={goBack}>
                        <ArrowLeft />
                        {activePackage ? locale.common.backToPackages : locale.common.backToOverview}
                    </button>
                )}
                <div className={styles.headerSpacer} />
                <div className={styles.modeToggle}>
                    <button type="button" className={styles.modeToggleActive}>{locale.common.structural}</button>
                    <button type="button">{locale.common.domain}</button>
                </div>
                <button type="button" className={styles.headerButton} onClick={() => setSelectedNodeId(null)}>
                    <GitCompare />
                    {locale.common.diff}
                </button>
                <button type="button" className={styles.headerButton} onClick={() => fitView({ duration: 450, padding: 0.18 })}>
                    <SlidersHorizontal />
                    {locale.common.detail}: {locale.common.medium}
                </button>
                <div className={styles.filterGroup}>
                    {(Object.keys(filters.nodeKinds) as CardsNodeKind[]).map((kind) => (
                        <button
                            key={kind}
                            type="button"
                            onClick={() => updateFilters((current) => ({
                                ...current,
                                nodeKinds: { ...current.nodeKinds, [kind]: !current.nodeKinds[kind] },
                            }))}
                            className={filters.nodeKinds[kind] ? styles.filterActive : styles.filterInactive}
                        >
                            <span className={styles.filterDot} data-kind={kind} />
                            {locale.filters[kind]}
                        </button>
                    ))}
                </div>
                <div className={styles.actionGroup}>
                    <CardsFilterPanel
                        model={model}
                        locale={locale}
                        filters={filters}
                        availableEdgeTypes={availableEdgeTypes}
                        open={filterPanelOpen}
                        active={hasActiveFilters}
                        onOpenChange={setFilterPanelOpen}
                        onUpdate={updateFilters}
                        onReset={resetFilters}
                    />
                    <button type="button" className={styles.headerButton} onClick={exportGraph}>
                        <Download />
                        {locale.common.export}
                    </button>
                    <button type="button" className={styles.headerButton} onClick={() => setPathFinderOpen(true)}>
                        <Route />
                        {locale.common.path}
                    </button>
                    <button
                        type="button"
                        className={styles.headerButton}
                        onClick={() => onLocaleChange(localeCode === 'zh' ? 'en' : 'zh')}
                        aria-label={locale.common.language}
                    >
                        <Languages />
                        {locale.common.switchLanguage}
                    </button>
                    <button type="button" className={styles.iconOnlyButton} onClick={() => document.documentElement.classList.toggle('ua-cards-alt-theme')} aria-label={locale.common.theme}>
                        <Moon />
                    </button>
                    <button type="button" className={styles.iconOnlyButton} onClick={() => setShowOnboarding(true)} aria-label={locale.common.help}>
                        <CircleHelp />
                    </button>
                </div>
            </header>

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
                <section className={styles.flowWrap}>
                    <ReactFlow<CardsFlowNode, CardsFlowEdge>
                        nodes={nodes as CardsFlowNode[]}
                        edges={edges as CardsFlowEdge[]}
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
                        <AutoFitOnModel sliceKey={sliceKey} nodeCount={graphSlice.nodes.length} />
                        <SelectedNodeFitView selectedNodeId={selectedNodeId} sliceKey={sliceKey} />
                    </ReactFlow>
                    <div className={styles.breadcrumb}>
                        <GitBranch />
                        <button type="button" onClick={() => {
                            setActiveLayerId(null)
                            setActivePackageId(null)
                            setSelectedNodeId(null)
                        }}>{locale.common.projectOverview}</button>
                        {activeLayer && <><span>/</span><button type="button" onClick={() => setActivePackageId(null)}>{activeLayer.title}</button></>}
                        {activePackage && <><span>/</span><span>{activePackage.title}</span></>}
                    </div>
                    <div className={styles.graphHint}>
                        <span>{viewLabel}</span>
                        <span>{locale.common.neighbors}: {selectedNodeId ? selectionEdges.size : displayGraphEdges.length}</span>
                        <span>{locale.common.pressKeyboard}</span>
                    </div>
                    {tourActive && (
                        <div className={styles.tourFloating}>
                            <Sparkles />
                            <span>{locale.common.locatingTour}: {model.layers[tourIndex]?.title}</span>
                            <button type="button" onClick={() => goTourStep(tourIndex - 1)}>{locale.common.previous}</button>
                            <button type="button" onClick={() => goTourStep(tourIndex + 1)}>{locale.common.next}</button>
                            <button type="button" onClick={() => setTourActive(false)}>{locale.common.end}</button>
                        </div>
                    )}
                </section>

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
                <OnboardingOverlay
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

function CardsSearchBar({
    locale,
    query,
    setQuery,
    open,
    setOpen,
    mode,
    setMode,
    results,
    onReveal,
}: {
    locale: Props['locale']
    query: string
    setQuery: (query: string) => void
    open: boolean
    setOpen: (open: boolean) => void
    mode: SearchMode
    setMode: (mode: SearchMode) => void
    results: CardsSearchResult[]
    onReveal: (result: CardsSearchResult) => void
}) {
    const showDropdown = open && query.trim().length > 0 && results.length > 0
    return (
        <div className={styles.searchRow}>
            <div className={styles.searchRowInner}>
                <Search className={styles.searchIcon} />
                <input
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value)
                        setOpen(true)
                    }}
                    onFocus={() => setOpen(true)}
                    placeholder={locale.common.searchPlaceholder}
                    data-testid="ua-cards-search-input"
                />
                <div className={styles.searchModeToggle}>
                    <button type="button" className={mode === 'fuzzy' ? styles.searchModeActive : ''} onClick={() => setMode('fuzzy')}>
                        {locale.common.fuzzy}
                    </button>
                    <button type="button" className={mode === 'semantic' ? styles.searchModeActive : ''} onClick={() => setMode('semantic')}>
                        {locale.common.semantic}
                    </button>
                </div>
                {query.trim() && (
                    <span className={styles.searchCount}>
                        {results.length} {results.length === 1 ? locale.common.result : locale.common.results} ({mode === 'fuzzy' ? locale.common.fuzzy : locale.common.semantic})
                    </span>
                )}
                {query && (
                    <button type="button" onClick={() => setQuery('')} className={styles.iconButton} aria-label="Clear search">
                        <X />
                    </button>
                )}
            </div>
            {showDropdown && (
                <div className={styles.searchDropdown}>
                    {results.map((result) => (
                        <button
                            key={result.nodeId}
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => onReveal(result)}
                        >
                            <span className={styles.resultBadge}>{result.type}</span>
                            <span className={styles.resultMain}>{result.label}</span>
                            <span className={styles.resultDetail}>{result.detail}</span>
                            <span className={styles.relevanceBar}>
                                <span style={{ width: `${result.relevance}%` }} />
                            </span>
                            <span className={styles.resultScore}>{result.relevance}%</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

function CardsFilterPanel({
    model,
    locale,
    filters,
    availableEdgeTypes,
    open,
    active,
    onOpenChange,
    onUpdate,
    onReset,
}: {
    model: CardsGraphModel
    locale: Props['locale']
    filters: CardsFilterState
    availableEdgeTypes: string[]
    open: boolean
    active: boolean
    onOpenChange: (open: boolean) => void
    onUpdate: (next: (current: CardsFilterState) => CardsFilterState) => void
    onReset: () => void
}) {
    const panelRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        if (!open) return
        const onMouseDown = (event: MouseEvent) => {
            if (!panelRef.current?.contains(event.target as globalThis.Node)) onOpenChange(false)
        }
        document.addEventListener('mousedown', onMouseDown)
        return () => document.removeEventListener('mousedown', onMouseDown)
    }, [onOpenChange, open])

    const toggleNodeKind = useCallback((kind: CardsNodeKind) => {
        onUpdate((current) => ({
            ...current,
            nodeKinds: { ...current.nodeKinds, [kind]: !current.nodeKinds[kind] },
        }))
    }, [onUpdate])

    const toggleComplexity = useCallback((complexity: CardsComplexity) => {
        onUpdate((current) => ({
            ...current,
            complexities: { ...current.complexities, [complexity]: !current.complexities[complexity] },
        }))
    }, [onUpdate])

    const toggleLayer = useCallback((layerId: string) => {
        onUpdate((current) => {
            const nextLayerIds = new Set(current.layerIds)
            if (nextLayerIds.has(layerId)) nextLayerIds.delete(layerId)
            else nextLayerIds.add(layerId)
            return { ...current, layerIds: nextLayerIds }
        })
    }, [onUpdate])

    const toggleEdgeType = useCallback((edgeType: string) => {
        onUpdate((current) => ({
            ...current,
            edgeTypes: { ...current.edgeTypes, [edgeType]: current.edgeTypes[edgeType] === false },
        }))
    }, [onUpdate])

    return (
        <div className={styles.filterPanelRoot} ref={panelRef}>
            <button
                type="button"
                className={`${styles.headerButton} ${active ? styles.headerButtonActive : ''}`}
                onClick={() => onOpenChange(!open)}
                title={locale.filterPanel.title}
                data-testid="ua-cards-filter-button"
            >
                <Filter />
                {locale.common.filter}
            </button>
            {open && (
                <div className={styles.filterPanel} data-testid="ua-cards-filter-panel">
                    <div className={styles.filterPanelSection}>
                        <h3>{locale.filterPanel.nodeTypes}</h3>
                        <div className={styles.filterOptionList}>
                            {(Object.keys(filters.nodeKinds) as CardsNodeKind[]).map((kind) => (
                                <label key={kind} className={styles.filterOption}>
                                    <input
                                        type="checkbox"
                                        checked={filters.nodeKinds[kind]}
                                        onChange={() => toggleNodeKind(kind)}
                                    />
                                    <span className={styles.filterDot} data-kind={kind} />
                                    <em>{locale.filters[kind]}</em>
                                </label>
                            ))}
                        </div>
                    </div>

                    <div className={styles.filterPanelSection}>
                        <h3>{locale.filterPanel.complexity}</h3>
                        <div className={styles.filterOptionList}>
                            {(Object.keys(filters.complexities) as CardsComplexity[]).map((complexity) => (
                                <label key={complexity} className={styles.filterOption}>
                                    <input
                                        type="checkbox"
                                        checked={filters.complexities[complexity]}
                                        onChange={() => toggleComplexity(complexity)}
                                    />
                                    <span className={styles.complexityDot} data-complexity={complexity} />
                                    <em>{locale.complexities[complexity]}</em>
                                </label>
                            ))}
                        </div>
                    </div>

                    <div className={styles.filterPanelSection}>
                        <h3>{locale.filterPanel.layers}</h3>
                        <p>{locale.filterPanel.layersHint}</p>
                        <div className={styles.filterOptionList}>
                            {model.layers.map((layer) => (
                                <label key={layer.id} className={styles.filterOption}>
                                    <input
                                        type="checkbox"
                                        checked={filters.layerIds.has(layer.id)}
                                        onChange={() => toggleLayer(layer.id)}
                                    />
                                    <span className={styles.filterSwatch} style={{ background: layer.color }} />
                                    <em title={layer.title}>{layer.title}</em>
                                </label>
                            ))}
                        </div>
                    </div>

                    <div className={styles.filterPanelSection}>
                        <h3>{locale.filterPanel.edgeCategories}</h3>
                        <div className={styles.filterOptionList}>
                            {availableEdgeTypes.map((edgeType) => (
                                <label key={edgeType} className={styles.filterOption}>
                                    <input
                                        type="checkbox"
                                        checked={filters.edgeTypes[edgeType] !== false}
                                        onChange={() => toggleEdgeType(edgeType)}
                                    />
                                    <span className={styles.edgeTypePill}>{edgeType}</span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {active && (
                        <button type="button" className={styles.filterResetButton} onClick={onReset}>
                            {locale.common.resetAll}
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}

function CardsPathFinderModal({
    nodes,
    edges,
    locale,
    selectedNodeId,
    onClose,
    onReveal,
    onResult,
}: {
    nodes: Node<CardsNodeData>[]
    edges: CardsFlowEdge[]
    locale: Props['locale']
    selectedNodeId: string | null
    onClose: () => void
    onReveal: (nodeId: string) => void
    onResult: (result: PathFinderResult | null) => void
}) {
    const selectableNodes = useMemo(() => {
        return [...nodes]
            .filter((node) => !node.hidden)
            .sort((a, b) => nodeOptionLabel(a).localeCompare(nodeOptionLabel(b)))
    }, [nodes])
    const nodeMap = useMemo(() => new Map(selectableNodes.map((node) => [node.id, node])), [selectableNodes])
    const [fromNodeId, setFromNodeId] = useState('')
    const [toNodeId, setToNodeId] = useState('')
    const [path, setPath] = useState<PathFinderResult | null>(null)
    const [status, setStatus] = useState<'idle' | 'found' | 'none' | 'same'>('idle')
    const [searching, setSearching] = useState(false)

    useEffect(() => {
        const candidateIds = new Set(selectableNodes.map((node) => node.id))
        setFromNodeId((current) => {
            if (current && candidateIds.has(current)) return current
            if (selectedNodeId && candidateIds.has(selectedNodeId)) return selectedNodeId
            return selectableNodes[0]?.id ?? ''
        })
        setToNodeId((current) => current && candidateIds.has(current) ? current : '')
        setPath(null)
        setStatus('idle')
        onResult(null)
    }, [onResult, selectableNodes, selectedNodeId])

    const chooseFrom = useCallback((nodeId: string) => {
        setFromNodeId(nodeId)
        setPath(null)
        setStatus('idle')
        onResult(null)
    }, [onResult])

    const chooseTo = useCallback((nodeId: string) => {
        setToNodeId(nodeId)
        setPath(null)
        setStatus('idle')
        onResult(null)
    }, [onResult])

    const findPath = useCallback(() => {
        if (!fromNodeId || !toNodeId) return
        if (fromNodeId === toNodeId) {
            setPath(null)
            setStatus('same')
            onResult(null)
            return
        }
        setSearching(true)
        const result = findShortestVisiblePath(edges, fromNodeId, toNodeId)
        setPath(result)
        setStatus(result ? 'found' : 'none')
        onResult(result)
        setSearching(false)
    }, [edges, fromNodeId, onResult, toNodeId])

    const handleReveal = useCallback((nodeId: string) => {
        onReveal(nodeId)
        onClose()
    }, [onClose, onReveal])

    const canFind = !!fromNodeId && !!toNodeId && fromNodeId !== toNodeId && !searching

    return (
        <div
            className={styles.pathFinderBackdrop}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose()
            }}
        >
            <div className={styles.pathFinderModal} role="dialog" aria-modal="true" aria-labelledby="ua-cards-path-title">
                <div className={styles.pathFinderHeader}>
                    <div className={styles.pathFinderTitleBlock}>
                        <div className={styles.pathFinderIcon}><Route /></div>
                        <div>
                            <h2 id="ua-cards-path-title">{locale.pathFinder.title}</h2>
                            <p>{locale.pathFinder.currentViewOnly}</p>
                        </div>
                    </div>
                    <button type="button" className={styles.pathFinderClose} onClick={onClose} aria-label={locale.codeViewer.closeViewer}>
                        <X />
                    </button>
                </div>
                <div className={styles.pathFinderBody}>
                    <p className={styles.pathFinderIntro}>{locale.pathFinder.body}</p>
                    <label className={styles.pathFinderField}>
                        <span>{locale.pathFinder.fromNode}</span>
                        <select value={fromNodeId} onChange={(event) => chooseFrom(event.target.value)} data-testid="ua-cards-path-from">
                            <option value="">{locale.pathFinder.selectNode}</option>
                            {selectableNodes.map((node) => (
                                <option key={node.id} value={node.id}>
                                    {nodeOptionLabel(node)}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className={styles.pathFinderField}>
                        <span>{locale.pathFinder.toNode}</span>
                        <select value={toNodeId} onChange={(event) => chooseTo(event.target.value)} data-testid="ua-cards-path-to">
                            <option value="">{locale.pathFinder.selectNode}</option>
                            {selectableNodes.map((node) => (
                                <option key={node.id} value={node.id}>
                                    {nodeOptionLabel(node)}
                                </option>
                            ))}
                        </select>
                    </label>
                    <button
                        type="button"
                        className={styles.pathFinderPrimary}
                        disabled={!canFind}
                        onClick={findPath}
                        data-testid="ua-cards-path-find"
                    >
                        {searching ? locale.pathFinder.searching : locale.pathFinder.findPath}
                    </button>
                    {status === 'same' && <div className={styles.pathFinderEmpty}>{locale.pathFinder.sameNode}</div>}
                    {status === 'none' && <div className={styles.pathFinderEmpty}>{locale.pathFinder.noPath}</div>}
                    {status === 'found' && path && (
                        <div className={styles.pathFinderResult} data-testid="ua-cards-path-result">
                            <div className={styles.pathFinderResultHeader}>
                                <strong>{locale.pathFinder.pathFound}</strong>
                                <span>{path.nodeIds.length} {locale.pathFinder.nodes}</span>
                            </div>
                            <div className={styles.pathFinderSteps}>
                                {path.nodeIds.map((nodeId, index) => {
                                    const node = nodeMap.get(nodeId)
                                    if (!node) return null
                                    return (
                                        <button
                                            key={`${nodeId}:${index}`}
                                            type="button"
                                            className={styles.pathFinderStep}
                                            onClick={() => handleReveal(nodeId)}
                                            title={locale.pathFinder.clickToReveal}
                                        >
                                            <span>{index + 1}</span>
                                            <div>
                                                <strong>{node.data.label}</strong>
                                                <em>{node.data.eyebrow || locale.filters[node.data.kind]} · {node.data.detail || node.data.subtitle}</em>
                                            </div>
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

function CardsCodeViewer({
    projectId,
    selection,
    locale,
    presentation = 'dock',
    onClose,
    onExpand,
}: {
    projectId: string
    selection: CodeViewerSelection
    locale: Props['locale']
    presentation?: 'dock' | 'modal'
    onClose: () => void
    onExpand?: () => void
}) {
    const filePath = selection.kind === 'file' ? selection.file.id : selection.symbol.fileId
    const sourcePath = normalizeSourcePath(filePath)
    const title = selection.kind === 'file' ? selection.file.name : selection.symbol.name
    const highlightedRange = useMemo(() => {
        if (selection.kind !== 'symbol' || !selection.symbol.startLine) return null
        return {
            start: selection.symbol.startLine,
            end: selection.symbol.endLine ?? selection.symbol.startLine,
        }
    }, [selection])
    const query = useQuery({
        queryKey: ['ua-cards-code-viewer', projectId, sourcePath],
        queryFn: () => api.files.content(projectId, sourcePath),
        staleTime: 5 * 60 * 1000,
    })
    const bodyRef = useRef<HTMLDivElement | null>(null)
    const content = query.data?.content ?? ''
    const lines = useMemo(() => content.split('\n'), [content])
    const language = query.data?.extension ? query.data.extension.replace(/^\./, '') : fallbackLanguage(sourcePath)
    const lineInfo = highlightedRange
        ? `${locale.codeViewer.lines} ${highlightedRange.start}-${highlightedRange.end}`
        : locale.codeViewer.fullFile
    const isModal = presentation === 'modal'

    useEffect(() => {
        if (!query.data || !highlightedRange) return
        const frame = requestAnimationFrame(() => {
            bodyRef.current
                ?.querySelector('[data-highlighted-line="true"]')
                ?.scrollIntoView({ block: 'center' })
        })
        return () => cancelAnimationFrame(frame)
    }, [highlightedRange, query.data])

    return (
        <div className={styles.codeViewer}>
            <div className={styles.codeViewerHeader}>
                <div className={styles.codeViewerTitleBlock}>
                    <div className={styles.codeViewerMeta}>
                        <span>{language || 'text'}</span>
                        <span>{lineInfo}</span>
                    </div>
                    <div className={styles.codeViewerTitle} title={title}>{title}</div>
                    <div className={styles.codeViewerPath} title={sourcePath}>{sourcePath}</div>
                </div>
                <div className={styles.codeViewerActions}>
                    {onExpand && !isModal && (
                        <button type="button" onClick={onExpand} title={locale.codeViewer.openLarger} aria-label={locale.codeViewer.openLarger}>
                            <Maximize2 />
                        </button>
                    )}
                    <button type="button" onClick={onClose} title={isModal ? locale.codeViewer.closeExpanded : locale.codeViewer.closeViewer} aria-label={isModal ? locale.codeViewer.closeExpanded : locale.codeViewer.closeViewer}>
                        <X />
                    </button>
                </div>
            </div>
            <div className={styles.codeViewerBody} ref={bodyRef}>
                {query.isLoading ? (
                    <div className={styles.codeViewerState}>{locale.codeViewer.loading}</div>
                ) : query.isError ? (
                    <div className={styles.codeViewerState}>
                        <strong>{locale.codeViewer.sourceUnavailable}</strong>
                        <span>{query.error instanceof Error ? query.error.message : String(query.error)}</span>
                    </div>
                ) : query.data?.is_binary ? (
                    <div className={styles.codeViewerState}>
                        <strong>{locale.codeViewer.binaryTitle}</strong>
                        <span>{locale.codeViewer.binaryHint}</span>
                    </div>
                ) : query.data ? (
                    <>
                        <div className={styles.codeViewerFileMeta}>
                            <span>{query.data.line_count} {locale.codeViewer.linesLabel}</span>
                            <span>{formatBytes(query.data.size)}</span>
                            {query.data.truncated && <strong>{locale.codeViewer.truncated}</strong>}
                        </div>
                        <pre className={styles.codeViewerPre}>
                            {lines.map((line, index) => {
                                const lineNumber = index + 1
                                const highlighted = highlightedRange
                                    ? lineNumber >= highlightedRange.start && lineNumber <= highlightedRange.end
                                    : false
                                return (
                                    <div key={lineNumber} className={highlighted ? styles.codeLineHighlighted : styles.codeLine} data-highlighted-line={highlighted ? 'true' : undefined}>
                                        <span className={styles.codeLineNumber}>{lineNumber}</span>
                                        <code>{line || ' '}</code>
                                    </div>
                                )
                            })}
                        </pre>
                    </>
                ) : (
                    <div className={styles.codeViewerState}>{locale.codeViewer.noFile}</div>
                )}
            </div>
        </div>
    )
}

function fallbackLanguage(filePath: string): string {
    const ext = filePath.split('.').pop()?.toLowerCase()
    if (!ext || ext === filePath) return 'text'
    return ext
}

function normalizeSourcePath(path: string): string {
    const normalized = path.replace(/\\/g, '/')
    const sourceIndex = normalized.lastIndexOf('/source/')
    if (sourceIndex >= 0) return normalized.slice(sourceIndex + '/source/'.length)
    return normalized.replace(/^\/+/, '')
}

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

type NodeLocalizationOptions = {
    isPackageDetail?: boolean
    isExpanded?: boolean
}

type ProjectedEdgeBucket = {
    key: string
    source: string
    target: string
    count: number
    projected: boolean
    relTypes: Set<string>
    scopes: Set<string>
    baseEdge: CardsFlowEdge
}

function createInitialFilterState(model: CardsGraphModel): CardsFilterState {
    return {
        nodeKinds: { ...INITIAL_NODE_KIND_FILTERS },
        complexities: { ...INITIAL_COMPLEXITY_FILTERS },
        layerIds: new Set<string>(),
        edgeTypes: Object.fromEntries(allEdgeTypes(model).map((type) => [type, true])),
    }
}

function allEdgeTypes(model: CardsGraphModel): string[] {
    const types = new Set<string>(['contains'])
    for (const relation of model.relations) types.add(relation.relType)
    const slices = [
        { edges: model.overviewEdges },
        ...Array.from(model.packageOverviewByLayer.values()),
        ...Array.from(model.detailByPackage.values()),
    ]
    for (const slice of slices) {
        for (const edge of slice.edges) {
            for (const type of splitEdgeTypes(edge.data?.relType)) types.add(type)
        }
    }
    return Array.from(types).filter(Boolean).sort((a, b) => a.localeCompare(b))
}

function areFiltersActive(filters: CardsFilterState, model: CardsGraphModel): boolean {
    return Object.values(filters.nodeKinds).some((enabled) => !enabled)
        || Object.values(filters.complexities).some((enabled) => !enabled)
        || filters.layerIds.size > 0
        || allEdgeTypes(model).some((type) => filters.edgeTypes[type] === false)
}

function isNodeAllowedByFilters(
    node: CardsFlowNode,
    selection: CardsSelection | undefined,
    filters: CardsFilterState,
    model: CardsGraphModel,
): boolean {
    if (!filters.nodeKinds[node.data.kind]) return false
    const complexity = complexityForNode(node, selection)
    if (!filters.complexities[complexity]) return false
    if (filters.layerIds.size === 0) return true
    const layerId = layerIdForNode(node, selection, model)
    return !!layerId && filters.layerIds.has(layerId)
}

function isEdgeAllowedByFilters(edge: CardsFlowEdge, filters: CardsFilterState): boolean {
    const edgeTypes = splitEdgeTypes(edge.data?.relType)
    if (edgeTypes.length === 0) return true
    return edgeTypes.some((type) => filters.edgeTypes[type] !== false)
}

function splitEdgeTypes(relType: string | undefined): string[] {
    if (!relType) return []
    return relType.split(',').map((item) => item.trim()).filter(Boolean)
}

function layerIdForNode(
    node: CardsFlowNode,
    selection: CardsSelection | undefined,
    model: CardsGraphModel,
): string | null {
    if (selection?.kind === 'layer') return selection.id
    if (selection?.kind === 'package') return model.layerByPackage.get(selection.id)?.id ?? null
    if (selection?.kind === 'file') return model.layerByPackage.get(selection.file.packageId)?.id ?? null
    if (selection?.kind === 'symbol') {
        const packageId = selection.file?.packageId ?? selection.pkg?.id
        return packageId ? model.layerByPackage.get(packageId)?.id ?? null : null
    }
    if (node.id.startsWith('portal:')) {
        const packageId = node.id.slice('portal:'.length)
        return model.layerByPackage.get(packageId)?.id ?? null
    }
    return null
}

function complexityForNode(node: CardsFlowNode, selection: CardsSelection | undefined): CardsComplexity {
    if (selection?.kind === 'layer') {
        if (selection.layer.symbolCount > 1200 || selection.layer.packageCount > 20) return 'complex'
        if (selection.layer.symbolCount > 250 || selection.layer.packageCount > 6) return 'moderate'
        return 'simple'
    }
    if (selection?.kind === 'package') {
        const symbolCount = selection.pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)
        if (symbolCount > 350 || selection.pkg.files.length > 24 || selection.pkg.spread > 0.7) return 'complex'
        if (symbolCount > 80 || selection.pkg.files.length > 8 || selection.pkg.spread > 0.35) return 'moderate'
        return 'simple'
    }
    if (selection?.kind === 'file') {
        if (selection.file.loc > 420 || selection.file.symbolCount > 28) return 'complex'
        if (selection.file.loc > 120 || selection.file.symbolCount > 8) return 'moderate'
        return 'simple'
    }
    if (selection?.kind === 'symbol') {
        if (selection.symbol.degree > 12 || selection.symbol.loc > 90) return 'complex'
        if (selection.symbol.degree > 3 || selection.symbol.loc > 30) return 'moderate'
        return 'simple'
    }
    if (node.id.startsWith('portal:')) return 'moderate'
    return 'moderate'
}

function isNodeVisibleInPackageDetail(
    node: CardsFlowNode,
    selection: CardsSelection | undefined,
    isPackageDetail: boolean,
    expandedFileIds: Set<string>,
): boolean {
    if (!isPackageDetail) return true
    if (node.data.kind !== 'symbol') return true
    return selection?.kind === 'symbol' ? expandedFileIds.has(selection.symbol.fileId) : false
}

function buildVisibleEdges(
    edges: CardsFlowEdge[],
    model: CardsGraphModel,
    expandedFileIds: Set<string>,
    visibleNodeIds: Set<string>,
    isPackageDetail: boolean,
): CardsFlowEdge[] {
    if (!isPackageDetail) {
        return edges.filter((edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target))
    }

    const hierarchyEdges: CardsFlowEdge[] = []
    const buckets = new Map<string, ProjectedEdgeBucket>()
    for (const edge of edges) {
        const kind = edge.data?.kind ?? 'relation'
        if (kind === 'hierarchy') {
            if (visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)) hierarchyEdges.push(edge)
            continue
        }

        const projectedSource = projectEdgeEndpoint(edge.source, model, expandedFileIds)
        const projectedTarget = projectEdgeEndpoint(edge.target, model, expandedFileIds)
        if (!projectedSource || !projectedTarget || projectedSource === projectedTarget) continue
        if (!visibleNodeIds.has(projectedSource) || !visibleNodeIds.has(projectedTarget)) continue

        const [source, target] = stableEdgeEndpoints(projectedSource, projectedTarget)
        const key = `${source}\u0000${target}`
        const current = buckets.get(key)
        if (current) {
            current.count += 1
            current.projected = current.projected || projectedSource !== edge.source || projectedTarget !== edge.target
            if (edge.data?.relType) current.relTypes.add(edge.data.relType)
            if (edge.data?.scope) current.scopes.add(edge.data.scope)
        } else {
            buckets.set(key, {
                key,
                source,
                target,
                count: 1,
                projected: projectedSource !== edge.source || projectedTarget !== edge.target,
                relTypes: new Set(edge.data?.relType ? [edge.data.relType] : []),
                scopes: new Set(edge.data?.scope ? [edge.data.scope] : []),
                baseEdge: edge,
            })
        }
    }

    const projectedEdges = Array.from(buckets.values()).map((bucket) => {
        const relType = Array.from(bucket.relTypes).sort().join(', ') || bucket.baseEdge.data?.relType || 'relation'
        const aggregated = bucket.count > 1 || bucket.projected || bucket.baseEdge.data?.kind === 'aggregated'
        const strokeWidth = aggregated ? Math.min(1 + Math.log2(bucket.count + 1), 5) : numericStrokeWidth(bucket.baseEdge.style?.strokeWidth, 1.5)
        const scope = bucket.scopes.size === 1 ? Array.from(bucket.scopes)[0] : undefined
        return {
            ...bucket.baseEdge,
            id: aggregated ? `projected:${bucket.key}:${bucket.count}:${relType}` : bucket.baseEdge.id,
            source: bucket.source,
            target: bucket.target,
            label: bucket.count > 1 ? String(bucket.count) : bucket.baseEdge.label,
            data: {
                ...(bucket.baseEdge.data ?? {}),
                kind: aggregated ? 'aggregated' : 'relation',
                relType,
                scope,
                sourceEntity: bucket.baseEdge.data?.sourceEntity ?? bucket.source,
                targetEntity: bucket.baseEdge.data?.targetEntity ?? bucket.target,
            },
            style: {
                ...(bucket.baseEdge.style ?? {}),
                stroke: aggregated ? 'rgba(212,165,116,0.32)' : (bucket.baseEdge.style?.stroke ?? 'rgba(212,165,116,0.42)'),
                strokeWidth,
                strokeDasharray: bucket.projected ? undefined : bucket.baseEdge.style?.strokeDasharray,
            },
            labelStyle: bucket.count > 1
                ? { fill: '#a39787', fontSize: 11, fontWeight: 700 }
                : bucket.baseEdge.labelStyle,
        } satisfies CardsFlowEdge
    })

    return [...hierarchyEdges, ...projectedEdges]
}

function projectEdgeEndpoint(nodeId: string, model: CardsGraphModel, expandedFileIds: Set<string>): string {
    const selection = model.nodeToSelection.get(nodeId)
    if (selection?.kind !== 'symbol') return nodeId
    if (expandedFileIds.has(selection.symbol.fileId)) return nodeId
    return selection.file?.nodeId ?? nodeId
}

function stableEdgeEndpoints(source: string, target: string): [string, string] {
    return source.localeCompare(target) <= 0 ? [source, target] : [target, source]
}

function numericStrokeWidth(value: unknown, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function expandedSymbolPosition(symbol: CardsSymbol, file: CardsFile, fileNode: CardsFlowNode | undefined): { x: number; y: number } {
    if (!fileNode) return { x: 0, y: 0 }
    const renderedSymbols = file.symbols.filter((item) => item.rendered)
    const index = Math.max(0, renderedSymbols.findIndex((item) => item.id === symbol.id))
    const fileCenterX = fileNode.position.x + FILE_CARD_W / 2
    const fileCenterY = fileNode.position.y + FILE_CARD_H / 2
    const angle = deterministicAngle(file.id) + index * 2.399963229728653
    const radius = 280 + Math.sqrt(index) * 82
    return {
        x: fileCenterX + Math.cos(angle) * radius - SYMBOL_CARD_W / 2,
        y: fileCenterY + Math.sin(angle) * radius - SYMBOL_CARD_H / 2,
    }
}

function deterministicAngle(id: string): number {
    let hash = 2166136261
    for (let i = 0; i < id.length; i++) {
        hash ^= id.charCodeAt(i)
        hash = Math.imul(hash, 16777619)
    }
    return (((hash >>> 0) % 6283) / 1000)
}

function decorateEdge(edge: CardsFlowEdge, hasSelection: boolean, selected: boolean, pathHit: boolean): Edge<CardsEdgeData> {
    if (pathHit) {
        return {
            ...edge,
            animated: true,
            style: { ...(edge.style ?? {}), stroke: 'rgba(117, 214, 169, 0.95)', strokeWidth: Math.max(numericStrokeWidth(edge.style?.strokeWidth, 1.5), 3.2) },
            labelStyle: { fill: '#75d6a9', fontSize: 11, fontWeight: 800 },
        }
    }
    if (!hasSelection) return edge
    if (selected) {
        return {
            ...edge,
            animated: true,
            style: { ...(edge.style ?? {}), stroke: 'rgba(212,165,116,0.88)', strokeWidth: 2.6 },
            labelStyle: { fill: '#d4a574', fontSize: 11, fontWeight: 700 },
        }
    }
    return {
        ...edge,
        animated: false,
        style: { ...(edge.style ?? {}), stroke: 'rgba(212,165,116,0.08)', strokeWidth: 1 },
        labelStyle: { fill: 'rgba(163,151,135,0.2)', fontSize: 10 },
    }
}

function buildSearchHits(model: CardsGraphModel, query: string, nodes: CardsFlowNode[]): Set<string> {
    if (!query) return new Set()
    const hits = new Set<string>()
    for (const node of nodes) {
        const haystack = `${node.data.label} ${node.data.subtitle} ${node.data.detail} ${node.data.metric}`.toLowerCase()
        if (haystack.includes(query)) {
            hits.add(node.id)
            const selection = model.nodeToSelection.get(node.id)
            if (selection?.kind === 'file') hits.add(selection.file.packageId ? `pkg:${selection.file.packageId}` : '')
            if (selection?.kind === 'symbol') {
                if (selection.file) hits.add(selection.file.nodeId)
                if (selection.pkg) hits.add(selection.pkg.nodeId)
            }
        }
    }
    hits.delete('')
    return hits
}

function buildSearchResults(model: CardsGraphModel, query: string, locale: CardsLocale): CardsSearchResult[] {
    if (!query) return []
    const seen = new Set<string>()
    const results: CardsSearchResult[] = []
    for (const selection of Array.from(model.nodeToSelection.values())) {
        if (seen.has(selection.nodeId)) continue
        seen.add(selection.nodeId)
        const label = selectionLabel(selection)
        const detail = selectionDetail(selection, locale)
        const type = selectionKind(selection, locale)
        const haystack = `${label} ${detail} ${type} ${selection.id}`.toLowerCase()
        if (!haystack.includes(query)) continue
        const starts = label.toLowerCase().startsWith(query)
        const exact = label.toLowerCase() === query || selection.id.toLowerCase() === query
        results.push({
            nodeId: selection.nodeId,
            label,
            type,
            detail,
            relevance: exact ? 99 : starts ? 86 : Math.max(42, 78 - haystack.indexOf(query)),
            selection,
        })
    }
    const fileSelectionById = new Map<string, Extract<CardsSelection, { kind: 'file' }>>()
    for (const selection of Array.from(model.nodeToSelection.values())) {
        if (selection.kind === 'file') fileSelectionById.set(selection.id, selection)
    }
    for (const symbol of model.symbols) {
        if (seen.has(symbol.nodeId)) continue
        const fileSelection = fileSelectionById.get(symbol.fileId)
        if (!fileSelection) continue
        const haystack = `${symbol.name} ${symbol.kind} ${symbol.fileId} ${symbol.id}`.toLowerCase()
        if (!haystack.includes(query)) continue
        const starts = symbol.name.toLowerCase().startsWith(query)
        const exact = symbol.name.toLowerCase() === query || symbol.id.toLowerCase() === query
        seen.add(symbol.nodeId)
        results.push({
            nodeId: symbol.rendered ? symbol.nodeId : fileSelection.nodeId,
            label: symbol.name,
            type: symbol.kind || locale.nodeKinds.symbol,
            detail: symbol.rendered ? symbol.fileId : `${symbol.fileId} · ${locale.panel.aggregated}`,
            relevance: exact ? 98 : starts ? 84 : Math.max(40, 74 - haystack.indexOf(query)),
            selection: symbol.rendered ? model.nodeToSelection.get(symbol.nodeId) ?? fileSelection : fileSelection,
        })
    }
    return results
        .sort((a, b) => b.relevance - a.relevance || kindRank(a.selection.kind) - kindRank(b.selection.kind) || a.label.localeCompare(b.label))
        .slice(0, 5)
}

function kindRank(kind: string): number {
    if (kind === 'layer') return 0
    if (kind === 'package') return 1
    if (kind === 'file') return 2
    return 3
}

function selectionKind(selection: CardsSelection, locale: CardsLocale): string {
    if (selection.kind === 'layer') return locale.nodeKinds.layer
    if (selection.kind === 'package') return locale.nodeKinds.package
    if (selection.kind === 'file') return locale.nodeKinds.file
    return selection.symbol.kind || locale.nodeKinds.symbol
}

function selectionLabel(selection: CardsSelection): string {
    if (selection.kind === 'layer') return selection.layer.title
    if (selection.kind === 'package') return selection.pkg.title
    if (selection.kind === 'file') return selection.file.name
    return selection.symbol.name
}

function selectionDetail(selection: CardsSelection, locale: CardsLocale): string {
    if (selection.kind === 'layer') return `${selection.layer.packageCount} ${locale.common.packages} · ${selection.layer.fileCount} ${locale.common.files}`
    if (selection.kind === 'package') return `${selection.pkg.files.length} ${locale.common.files}`
    if (selection.kind === 'file') return normalizeSourcePath(selection.file.id)
    return normalizeSourcePath(selection.symbol.fileId)
}

function buildAdjacency(edges: CardsFlowEdge[]) {
    const neighborsByNode = new Map<string, Set<string>>()
    const edgeIdsByNode = new Map<string, Set<string>>()
    for (const edge of edges) {
        addSet(neighborsByNode, edge.source, edge.target)
        addSet(neighborsByNode, edge.target, edge.source)
        addSet(edgeIdsByNode, edge.source, edge.id)
        addSet(edgeIdsByNode, edge.target, edge.id)
    }
    return { neighborsByNode, edgeIdsByNode }
}

function findShortestVisiblePath(edges: CardsFlowEdge[], fromNodeId: string, toNodeId: string): PathFinderResult | null {
    const adjacency = new Map<string, Array<{ nodeId: string; edgeId: string }>>()
    for (const edge of edges) {
        addPathNeighbor(adjacency, edge.source, edge.target, edge.id)
        addPathNeighbor(adjacency, edge.target, edge.source, edge.id)
    }

    const queue = [fromNodeId]
    const visited = new Set<string>([fromNodeId])
    const parentByNode = new Map<string, { prevNodeId: string; edgeId: string }>()
    for (let cursor = 0; cursor < queue.length; cursor++) {
        const nodeId = queue[cursor]
        if (nodeId === toNodeId) break
        for (const next of adjacency.get(nodeId) ?? []) {
            if (visited.has(next.nodeId)) continue
            visited.add(next.nodeId)
            parentByNode.set(next.nodeId, { prevNodeId: nodeId, edgeId: next.edgeId })
            queue.push(next.nodeId)
        }
    }

    if (!visited.has(toNodeId)) return null

    const nodeIds = [toNodeId]
    const edgeIds: string[] = []
    let current = toNodeId
    while (current !== fromNodeId) {
        const parent = parentByNode.get(current)
        if (!parent) return null
        edgeIds.unshift(parent.edgeId)
        nodeIds.unshift(parent.prevNodeId)
        current = parent.prevNodeId
    }
    return { nodeIds, edgeIds }
}

function addPathNeighbor(map: Map<string, Array<{ nodeId: string; edgeId: string }>>, source: string, target: string, edgeId: string) {
    const list = map.get(source) ?? []
    list.push({ nodeId: target, edgeId })
    map.set(source, list)
}

function nodeOptionLabel(node: Node<CardsNodeData>): string {
    const kind = node.data.eyebrow || (node.data.kind === 'symbol' && node.data.subtitle ? node.data.subtitle : node.data.kind)
    const detail = nodeOptionDetail(node)
    return detail ? `${node.data.label} (${kind}) · ${detail}` : `${node.data.label} (${kind})`
}

function nodeOptionDetail(node: Node<CardsNodeData>): string {
    const rawDetail = node.data.kind === 'file'
        ? node.data.subtitle
        : node.data.detail || node.data.subtitle
    return rawDetail ? normalizeSourcePath(rawDetail) : ''
}

function localSelectedNodes(neighborsByNode: Map<string, Set<string>>, selectedNodeId: string | null): Set<string> {
    if (!selectedNodeId) return new Set()
    return new Set([selectedNodeId, ...Array.from(neighborsByNode.get(selectedNodeId) ?? new Set<string>())])
}

function localSelectedEdges(edgeIdsByNode: Map<string, Set<string>>, selectedNodeId: string | null): Set<string> {
    if (!selectedNodeId) return new Set()
    return new Set(Array.from(edgeIdsByNode.get(selectedNodeId) ?? new Set<string>()))
}

function addSet(map: Map<string, Set<string>>, key: string, value: string) {
    const set = map.get(key) ?? new Set<string>()
    set.add(value)
    map.set(key, set)
}

function localizedNodeData(
    node: CardsFlowNode,
    selection: CardsSelection | undefined,
    locale: CardsLocale,
    options: NodeLocalizationOptions = {},
): CardsNodeData {
    if (selection?.kind === 'layer') {
        const layer = selection.layer
        return {
            ...node.data,
            eyebrow: locale.nodeKinds.layer,
            detail: `${layer.packageCount} ${locale.common.packages} · ${layer.fileCount} ${locale.common.files}`,
            metric: `${layer.symbolCount} ${locale.common.symbols}`,
            mutedMetric: locale.common.clickToExplore,
        }
    }
    if (selection?.kind === 'package') {
        const pkg = selection.pkg
        return {
            ...node.data,
            eyebrow: locale.nodeKinds.package,
            detail: `${pkg.files.length} ${locale.common.files} · ${pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)} ${locale.common.symbols}`,
            metric: `${packageCohesion(pkg.spread)}% ${locale.panel.packageCohesion}`,
            mutedMetric: `${Math.round(pkg.spread * 100)}% ${locale.panel.spread}`,
        }
    }
    if (selection?.kind === 'file') {
        const file = selection.file
        const containerHint = options.isPackageDetail && file.renderedSymbolCount > 0
            ? `${file.renderedSymbolCount} ${locale.common.symbols} · ${options.isExpanded ? locale.common.clickToCollapse : locale.common.clickToExpand}`
            : null
        return {
            ...node.data,
            eyebrow: locale.nodeKinds.file,
            metric: `${file.symbolCount} ${locale.common.symbols}`,
            mutedMetric: containerHint ?? (file.hiddenSymbolCount > 0 ? `+${file.hiddenSymbolCount} ${locale.panel.aggregated}` : `${file.loc} LOC`),
        }
    }
    if (selection?.kind === 'symbol') {
        const symbol = selection.symbol
        return {
            ...node.data,
            detail: normalizeSourcePath(symbol.fileId),
            metric: `${symbol.degree} ${locale.common.links}`,
            mutedMetric: `${symbol.loc} LOC`,
        }
    }
    if (node.id.startsWith('portal:')) {
        return {
            ...node.data,
            eyebrow: locale.nodeKinds.package,
            detail: locale.common.connectedPackage,
            mutedMetric: locale.common.portal,
        }
    }
    return node.data
}

function ProjectOverviewPanel({
    model,
    locale,
    activeLayerId,
    tourActive,
    tourIndex,
    onStartTour,
    onTourStep,
    onReveal,
}: {
    model: CardsGraphModel
    locale: Props['locale']
    activeLayerId: string | null
    tourActive: boolean
    tourIndex: number
    onStartTour: () => void
    onTourStep: (index: number) => void
    onReveal: (nodeId: string) => void
}) {
    const totalNodes = model.stats.packages + model.stats.files + model.stats.renderedSymbols
    const avgConnections = totalNodes > 0 ? ((model.stats.renderedRelations * 2) / totalNodes).toFixed(1) : '0'
    const typeRows = [
        { label: locale.nodeKinds.package, count: model.stats.packages, color: '#d4a574', icon: Box },
        { label: locale.nodeKinds.file, count: model.stats.files, color: '#4a7c9b', icon: FileCode2 },
        { label: locale.nodeKinds.symbol, count: model.stats.renderedSymbols, color: '#5a9e6f', icon: Braces },
    ]
    const topConnected = Array.from(model.neighborsByNode.entries())
        .sort((a, b) => b[1].size - a[1].size)
        .slice(0, 5)
        .map(([nodeId, neighbors]) => ({ nodeId, count: neighbors.size, selection: model.nodeToSelection.get(nodeId) }))
        .filter((item): item is { nodeId: string; count: number; selection: CardsSelection } => !!item.selection)

    return (
        <div className={styles.projectOverview}>
            <h2>{locale.common.appName}</h2>
            <p>
                {model.stats.packages} {locale.common.packages}{locale.common.listSeparator}
                {model.stats.files} {locale.common.files}{locale.common.listSeparator}
                {model.stats.symbols} {locale.common.symbols}{locale.common.sentenceEnd}
            </p>
            <MetricGrid
                items={[
                    [locale.common.nodes, totalNodes],
                    [locale.common.edges, model.stats.renderedRelations],
                    [locale.common.layers, model.layers.length],
                    [locale.common.types, 3],
                ]}
            />

            <div className={styles.overviewCard}>
                <div className={styles.overviewCardHeader}>
                    <Sparkles />
                    <span>{locale.common.projectTour}</span>
                </div>
                <p>{model.layers.length} {locale.common.stepsGuidedWalkthrough}</p>
                <button type="button" className={styles.tourButton} onClick={onStartTour}>
                    {locale.common.startGuidedTour}
                </button>
                <div className={styles.tourList}>
                    {model.layers.map((layer, index) => (
                        <button
                            key={layer.id}
                            type="button"
                            className={(tourActive && tourIndex === index) || activeLayerId === layer.id ? styles.tourStepActive : styles.tourStep}
                            onClick={() => onTourStep(index)}
                        >
                            <span>{index + 1}</span>
                            <strong>{layer.title}</strong>
                            <em>{layer.fileCount} {locale.common.files}</em>
                        </button>
                    ))}
                </div>
            </div>

            <SectionTitle>{locale.common.nodeTypeDistribution}</SectionTitle>
            <div className={styles.typeBreakdown}>
                {typeRows.map((row) => {
                    const Icon = row.icon
                    return (
                        <div key={row.label} className={styles.typeRow}>
                            <Icon />
                            <span className={styles.typeDot} style={{ background: row.color }} />
                            <span>{row.label}</span>
                            <strong>{row.count}</strong>
                            <div className={styles.progressTrack}>
                                <div style={{ width: `${totalNodes > 0 ? Math.max(2, (row.count / totalNodes) * 100) : 0}%`, background: row.color }} />
                            </div>
                        </div>
                    )
                })}
            </div>

            <SectionTitle>{locale.common.layerDistribution}</SectionTitle>
            <div className={styles.list}>
                {model.layers.map((layer) => (
                    <button key={layer.id} type="button" className={styles.listItem} onClick={() => onReveal(layer.nodeId)}>
                        <span className={styles.swatch} style={{ background: layer.color }} />
                        <span className={styles.listMain}>{layer.title}</span>
                        <span className={styles.listMeta}>{layer.fileCount}</span>
                    </button>
                ))}
            </div>

            <SectionTitle>{locale.common.topConnected}</SectionTitle>
            <div className={styles.list}>
                {topConnected.map((item, index) => (
                    <button key={item.nodeId} type="button" className={styles.listItem} onClick={() => onReveal(item.nodeId)}>
                        <span className={styles.rankBadge}>{index + 1}</span>
                        <span className={styles.listMain}>{selectionLabel(item.selection)}</span>
                        <span className={styles.listMeta}>{item.count}</span>
                    </button>
                ))}
            </div>

            <div className={styles.avgCard}>
                <span>{locale.common.avgConnections}</span>
                <strong>{avgConnections}</strong>
            </div>
        </div>
    )
}

function InfoPanel({
    selection,
    model,
    locale,
    onPick,
    onOpenCode,
}: {
    selection: CardsSelection | null
    model: CardsGraphModel
    locale: Props['locale']
    onPick: (nodeId: string) => void
    onOpenCode: (selection: CardsSelection) => void
}) {
    if (!selection) {
        return (
            <div className={styles.emptyPanel}>
                <Filter />
                <h2>{locale.common.noSelection}</h2>
                <p>{locale.common.noSelectionHint}</p>
                <MetricGrid
                    items={[
                        [locale.panel.fileCount, model.stats.files],
                        [locale.panel.symbolCount, `${model.stats.renderedSymbols}/${model.stats.symbols}`],
                        [locale.panel.relations, model.stats.renderedRelations],
                    ]}
                />
            </div>
        )
    }
    if (selection.kind === 'layer') {
        const layer = selection.layer
        return (
            <div className={styles.panelBody}>
                <PanelTitle eyebrow={locale.nodeKinds.layer} title={layer.title} />
                <MetricGrid
                    items={[
                        [locale.common.packages, layer.packageCount],
                        [locale.panel.fileCount, layer.fileCount],
                        [locale.panel.symbolCount, layer.symbolCount],
                    ]}
                />
                <SectionTitle>{locale.common.packages}</SectionTitle>
                <div className={styles.list}>
                    {layer.packages.slice(0, 80).map((pkg) => (
                        <button key={pkg.id} className={styles.listItem} onClick={() => onPick(pkg.nodeId)}>
                            <span className={styles.swatch} style={{ background: pkg.color }} />
                            <span className={styles.listMain}>{pkg.title}</span>
                            <span className={styles.listMeta}>{pkg.files.length}</span>
                        </button>
                    ))}
                </div>
            </div>
        )
    }
    if (selection.kind === 'package') {
        const pkg = selection.pkg
        return (
            <div className={styles.panelBody}>
                <PanelTitle eyebrow={locale.nodeKinds.package} title={pkg.title} />
                <MetricGrid
                    items={[
                        [locale.panel.packageCohesion, `${packageCohesion(pkg.spread)}%`],
                        [locale.panel.fileCount, pkg.files.length],
                        [locale.panel.symbolCount, pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)],
                        [locale.panel.islandCount, pkg.islandCount],
                        [locale.panel.spread, `${Math.round(pkg.spread * 100)}%`],
                    ]}
                />
                <SectionTitle>{locale.panel.files}</SectionTitle>
                <div className={styles.list}>
                    {pkg.files.slice(0, 80).map((file) => (
                        <button key={file.id} className={styles.listItem} onClick={() => onPick(file.nodeId)}>
                            <span className={styles.swatch} style={{ background: file.color }} />
                            <span className={styles.listMain}>{normalizeSourcePath(file.id)}</span>
                            <span className={styles.listMeta}>{file.symbolCount}</span>
                        </button>
                    ))}
                </div>
            </div>
        )
    }
    if (selection.kind === 'file') {
        const file = selection.file
        return (
            <div className={styles.panelBody}>
                <PanelTitle eyebrow={locale.nodeKinds.file} title={file.name} subtitle={normalizeSourcePath(file.id)} />
                <MetricGrid
                    items={[
                        [locale.panel.symbolCount, file.symbolCount],
                        [locale.panel.rendered, file.renderedSymbolCount],
                        [locale.panel.aggregated, file.hiddenSymbolCount],
                        [locale.panel.loc, file.loc],
                    ]}
                />
                <button type="button" className={styles.panelActionButton} onClick={() => onOpenCode(selection)}>
                    <Code2 />
                    {locale.common.openCode}
                </button>
                <SectionTitle>{locale.panel.symbols}</SectionTitle>
                <div className={styles.list}>
                    {file.symbols.slice(0, 100).map((symbol) => (
                        <button key={symbol.id} className={styles.listItem} onClick={() => onPick(symbol.rendered ? symbol.nodeId : file.nodeId)}>
                            <span className={styles.kindPill}>{symbol.kind}</span>
                            <span className={styles.listMain}>{symbol.name}</span>
                            <span className={styles.listMeta}>{symbol.degree}</span>
                        </button>
                    ))}
                </div>
            </div>
        )
    }
    if (selection.kind !== 'symbol') return null
    const symbol = selection.symbol
    return (
        <div className={styles.panelBody}>
            <PanelTitle eyebrow={symbol.kind} title={symbol.name} subtitle={normalizeSourcePath(symbol.fileId)} />
            <MetricGrid
                items={[
                    [locale.panel.degree, symbol.degree],
                    [locale.panel.loc, symbol.loc],
                    [locale.panel.incoming, symbol.incoming.length],
                    [locale.panel.outgoing, symbol.outgoing.length],
                ]}
            />
            <button type="button" className={styles.panelActionButton} onClick={() => onOpenCode(selection)}>
                <Code2 />
                {locale.common.openCode}
            </button>
            <RelationList title={locale.panel.outgoing} relations={symbol.outgoing} locale={locale} onPick={onPick} />
            <RelationList title={locale.panel.incoming} relations={symbol.incoming} locale={locale} onPick={onPick} incoming />
        </div>
    )
}

function FilesPanel({ model, locale, onPick }: { model: CardsGraphModel; locale: Props['locale']; onPick: (nodeId: string) => void }) {
    return (
        <div className={styles.panelBody}>
            <PanelTitle eyebrow={locale.tabs.files} title={`${model.files.length} ${locale.common.files}`} />
            <div className={styles.list}>
                {model.files.map((file) => (
                    <button key={file.id} className={styles.listItem} onClick={() => onPick(file.nodeId)}>
                        <span className={styles.swatch} style={{ background: file.color }} />
                        <span className={styles.listMain}>{normalizeSourcePath(file.id)}</span>
                        <span className={styles.listMeta}>{file.symbolCount}</span>
                    </button>
                ))}
            </div>
        </div>
    )
}

function RelationList({
    title,
    relations,
    locale,
    onPick,
    incoming,
}: {
    title: string
    relations: CardsRelation[]
    locale: Props['locale']
    onPick: (nodeId: string) => void
    incoming?: boolean
}) {
    if (relations.length === 0) return null
    return (
        <>
            <SectionTitle>{title}</SectionTitle>
            <div className={styles.list}>
                {relations.slice(0, 80).map((relation) => {
                    const nodeId = incoming ? relation.sourceNodeId : relation.targetNodeId
                    return (
                        <button key={relation.id} className={styles.listItem} onClick={() => onPick(nodeId)}>
                            <span className={styles.kindPill}>{relation.relType}</span>
                            <span className={styles.listMain}>{incoming ? relation.source : relation.target}</span>
                            <span className={styles.listMeta}>{relation.aggregated ? locale.panel.aggregated : relation.scope}</span>
                        </button>
                    )
                })}
            </div>
        </>
    )
}

function PanelTitle({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
    return (
        <div className={styles.panelTitle}>
            <div className={styles.eyebrow}>{eyebrow}</div>
            <h2 title={title}>{title}</h2>
            {subtitle && <p title={subtitle}>{subtitle}</p>}
        </div>
    )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
    return <div className={styles.sectionTitle}>{children}</div>
}

function MetricGrid({ items }: { items: Array<[string, string | number]> }) {
    return (
        <div className={styles.metricGrid}>
            {items.map(([label, value]) => (
                <div key={label} className={styles.metric}>
                    <div>{value}</div>
                    <span>{label}</span>
                </div>
            ))}
        </div>
    )
}

function OnboardingOverlay({ locale, onDismiss }: { locale: Props['locale']; onDismiss: (remember: boolean) => void }) {
    const [stepIndex, setStepIndex] = useState(0)
    const steps = locale.onboarding
    const step = steps[stepIndex]
    const isFirst = stepIndex === 0
    const isLast = stepIndex === steps.length - 1

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation()
                onDismiss(false)
            }
        }
        document.addEventListener('keydown', onKey, true)
        return () => document.removeEventListener('keydown', onKey, true)
    }, [onDismiss])

    return (
        <div className={styles.onboardingOverlay} onClick={(event) => {
            if (event.target === event.currentTarget) onDismiss(false)
        }}>
            <div className={styles.onboardingCard} role="dialog" aria-modal="true" aria-labelledby="ua-cards-onboarding-title">
                <div className={styles.onboardingTag}>
                    <span>0{stepIndex + 1}</span>
                    <em>/ 0{steps.length}</em>
                    <i />
                    <strong>{locale.common.onboardingHeader}</strong>
                </div>
                <h2 id="ua-cards-onboarding-title">{step.title}</h2>
                <p>{step.body}</p>
                {step.hint && (
                    <blockquote>
                        <span>·</span>
                        {step.hint}
                    </blockquote>
                )}
                <div className={styles.onboardingProgress}>
                    {steps.map((_, index) => (
                        <span key={index} className={index === stepIndex ? styles.onboardingProgressActive : ''} />
                    ))}
                </div>
                <div className={styles.onboardingActions}>
                    <button type="button" className={styles.onboardingGhost} onClick={() => onDismiss(true)}>
                        {locale.common.onboardingSkip}
                    </button>
                    <div />
                    {!isFirst && (
                        <button type="button" className={styles.onboardingGhost} onClick={() => setStepIndex(stepIndex - 1)}>
                            {locale.common.onboardingPrev}
                        </button>
                    )}
                    {!isLast ? (
                        <button type="button" className={styles.onboardingPrimary} onClick={() => setStepIndex(stepIndex + 1)}>
                            {locale.common.onboardingNext}
                        </button>
                    ) : (
                        <button type="button" className={styles.onboardingPrimary} onClick={() => onDismiss(true)}>
                            {locale.common.onboardingFinish}
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}
