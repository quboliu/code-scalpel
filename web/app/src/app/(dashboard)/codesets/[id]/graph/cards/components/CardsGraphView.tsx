'use client'

import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { ReactFlowProvider, useReactFlow, type Node } from '@xyflow/react'
import { Contrast, Download, Filter, HelpCircle, Home, Languages, Maximize2, Moon, Route, Search, Sun } from 'lucide-react'
import '@xyflow/react/dist/style.css'

import styles from '../cards.module.css'
import { CardsCodeViewer } from './CardsCodeViewer'
import { CardsCommandPalette, type CardsCommandPaletteAction } from './CardsCommandPalette'
import { CardsDashboardShell } from './CardsDashboardShell'
import { CardsGraphCanvas } from './CardsGraphCanvas'
import { CardsHeader } from './CardsHeader'
import { CardsHelpOverlay } from './CardsHelpOverlay'
import { CardsOnboardingOverlay } from './CardsOnboardingOverlay'
import { CardsPathFinderModal } from './CardsPathFinderModal'
import { CardsSearchBar } from './CardsSearchBar'
import { CardsSidebar } from './CardsSidebar'
import { CardsWarningBanner } from './CardsWarningBanner'
import { useCardsCodeViewer } from './hooks/useCardsCodeViewer'
import { useCardsDashboardChrome } from './hooks/useCardsDashboardChrome'
import { useCardsDiffOverlay } from './hooks/useCardsDiffOverlay'
import { useCardsFilters } from './hooks/useCardsFilters'
import { useCardsKeyboardShortcuts } from './hooks/useCardsKeyboardShortcuts'
import { useCardsNavigation } from './hooks/useCardsNavigation'
import { useCardsOnboarding } from './hooks/useCardsOnboarding'
import { useCardsPathFinder } from './hooks/useCardsPathFinder'
import { useCardsPersonaMode } from './hooks/useCardsPersonaMode'
import { useCardsReadingTrail } from './hooks/useCardsReadingTrail'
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
import { buildCardsHelpShortcuts, cardsShortcutById, formatCardsShortcut } from '../lib/cardsShortcutRegistry'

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
        theme,
        setTheme,
        helpOpen,
        openHelp,
        closeHelp,
        commandPaletteOpen,
        openCommandPalette,
        closeCommandPalette,
        exportMenuOpen,
        setExportMenuOpen,
    } = useCardsDashboardChrome()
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
        diffMode,
        changedNodeIds,
        affectedNodeIds,
        toggleDiffMode,
    } = useCardsDiffOverlay()
    const {
        personaMode,
        setOverviewMode,
        setLearnMode,
        setDeepDiveMode,
    } = useCardsPersonaMode()
    const { trailItems, clearTrail } = useCardsReadingTrail({
        selection: selectedSelection,
        activeLayer,
        activePackage,
        locale,
    })
    const {
        showOnboarding,
        openOnboarding,
        dismissOnboarding,
    } = useCardsOnboarding()
    const { tourActive, tourIndex, goTourStep, endTour } = useCardsTour(model, focusProjectNode)

    const showOverviewMode = useCallback(() => {
        setOverviewMode()
        endTour()
        showProjectOverview()
    }, [endTour, setOverviewMode, showProjectOverview])

    const showLearnMode = useCallback(() => {
        setLearnMode()
        clearSelection()
    }, [clearSelection, setLearnMode])

    const showDeepDiveMode = useCallback(() => {
        setDeepDiveMode()
        fitView({ duration: 450, padding: 0.18 })
    }, [fitView, setDeepDiveMode])

    const goLearnTourStep = useCallback((index: number) => {
        setLearnMode()
        goTourStep(index)
    }, [goTourStep, setLearnMode])

    const endLearnTour = useCallback(() => {
        setLearnMode()
        endTour()
        clearSelection()
    }, [clearSelection, endTour, setLearnMode])

    const openSearchInput = useCallback(() => {
        setSearchOpen(true)
        window.requestAnimationFrame(() => {
            document.querySelector<HTMLInputElement>('[data-testid="ua-cards-search-input"]')?.focus()
        })
    }, [setSearchOpen])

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
        commandPaletteOpen,
        openCommandPalette,
        closeCommandPalette,
        helpOpen,
        closeHelp,
        openSearch: openSearchInput,
        openHelp,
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
    const helpShortcuts = useMemo(() => buildCardsHelpShortcuts(locale), [locale])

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

    const commandActions = useMemo<CardsCommandPaletteAction[]>(() => {
        const groups = locale.commandPalette.groups
        return [
            {
                id: 'search',
                group: groups.tools,
                title: locale.commandPalette.actions.searchTitle,
                description: locale.commandPalette.actions.searchDescription,
                icon: <Search />,
                shortcut: formatCardsShortcut(cardsShortcutById.search),
                keywords: ['find', 'query', 'search'],
                run: openSearchInput,
            },
            {
                id: 'filter',
                group: groups.tools,
                title: locale.commandPalette.actions.filterTitle,
                description: locale.commandPalette.actions.filterDescription,
                icon: <Filter />,
                keywords: ['node', 'edge', 'kind', 'type'],
                run: () => setFilterPanelOpen(true),
            },
            {
                id: 'path',
                group: groups.tools,
                title: locale.commandPalette.actions.pathTitle,
                description: locale.commandPalette.actions.pathDescription,
                icon: <Route />,
                keywords: ['route', 'relationship', 'shortest'],
                run: openPathFinder,
            },
            {
                id: 'export',
                group: groups.tools,
                title: locale.commandPalette.actions.exportTitle,
                description: locale.commandPalette.actions.exportDescription,
                icon: <Download />,
                keywords: ['json', 'csv', 'download'],
                run: () => setExportMenuOpen(true),
            },
            {
                id: 'fit-view',
                group: groups.view,
                title: locale.commandPalette.actions.fitTitle,
                description: locale.commandPalette.actions.fitDescription,
                icon: <Maximize2 />,
                keywords: ['zoom', 'viewport', 'canvas'],
                run: fitCurrentView,
            },
            {
                id: 'overview',
                group: groups.navigation,
                title: locale.commandPalette.actions.overviewTitle,
                description: locale.commandPalette.actions.overviewDescription,
                icon: <Home />,
                keywords: ['home', 'project', 'root'],
                run: showOverviewMode,
            },
            {
                id: 'help',
                group: groups.tools,
                title: locale.commandPalette.actions.helpTitle,
                description: locale.commandPalette.actions.helpDescription,
                icon: <HelpCircle />,
                shortcut: formatCardsShortcut(cardsShortcutById.help),
                keywords: ['shortcuts', 'guide', 'tour'],
                run: openHelp,
            },
            {
                id: 'language',
                group: groups.preferences,
                title: locale.commandPalette.actions.languageTitle,
                description: locale.commandPalette.actions.languageDescription,
                icon: <Languages />,
                keywords: ['locale', 'i18n', '中文', 'english'],
                run: () => onLocaleChange(localeCode === 'zh' ? 'en' : 'zh'),
            },
            {
                id: 'theme-dark',
                group: groups.preferences,
                title: locale.commandPalette.actions.themeDarkTitle,
                description: locale.themeMenu.darkDescription,
                icon: <Moon />,
                active: theme === 'dark',
                keywords: ['theme', 'dark'],
                run: () => setTheme('dark'),
            },
            {
                id: 'theme-light',
                group: groups.preferences,
                title: locale.commandPalette.actions.themeLightTitle,
                description: locale.themeMenu.lightDescription,
                icon: <Sun />,
                active: theme === 'light',
                keywords: ['theme', 'light'],
                run: () => setTheme('light'),
            },
            {
                id: 'theme-contrast',
                group: groups.preferences,
                title: locale.commandPalette.actions.themeContrastTitle,
                description: locale.themeMenu.contrastDescription,
                icon: <Contrast />,
                active: theme === 'contrast',
                keywords: ['theme', 'contrast'],
                run: () => setTheme('contrast'),
            },
        ]
    }, [
        fitCurrentView,
        locale,
        localeCode,
        onLocaleChange,
        openPathFinder,
        openHelp,
        openSearchInput,
        setExportMenuOpen,
        setFilterPanelOpen,
        setTheme,
        showOverviewMode,
        theme,
    ])

    useEffect(() => {
        resetPathFinderView()
    }, [resetPathFinderView, sliceKey])

    return (
        <CardsDashboardShell
            theme={theme}
            header={(
                <CardsHeader
                    model={model}
                    locale={locale}
                    localeCode={localeCode}
                    theme={theme}
                    viewSwitch={viewSwitch}
                    activeLayer={activeLayer}
                    activePackage={activePackage}
                    personaMode={personaMode}
                    tourActive={tourActive}
                    filters={filters}
                    availableEdgeTypes={availableEdgeTypes}
                    filterPanelOpen={filterPanelOpen}
                    exportMenuOpen={exportMenuOpen}
                    hasActiveFilters={hasActiveFilters}
                    diffMode={diffMode}
                    changedCount={changedNodeIds.size}
                    affectedCount={affectedNodeIds.size}
                    onOverview={showOverviewMode}
                    onLearn={showLearnMode}
                    onDeepDive={showDeepDiveMode}
                    onBack={goBack}
                    onFitView={fitCurrentView}
                    onToggleDiffMode={toggleDiffMode}
                    onToggleNodeKind={toggleNodeKindFilter}
                    onFilterPanelOpenChange={setFilterPanelOpen}
                    onFilterUpdate={updateFilters}
                    onFilterReset={resetFilters}
                    onOpenPathFinder={openPathFinder}
                    onExportMenuOpenChange={setExportMenuOpen}
                    onLocaleChange={onLocaleChange}
                    onThemeChange={setTheme}
                    onOpenCommandPalette={openCommandPalette}
                    onOpenHelp={openHelp}
                />
            )}
            search={(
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
            )}
            warning={<CardsWarningBanner issues={model.issues} locale={locale} />}
            canvas={(
                <CardsGraphCanvas
                    nodes={nodes as CardsFlowNode[]}
                    edges={edges as CardsFlowEdge[]}
                    locale={locale}
                    layers={model.layers}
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
                    onProjectOverview={showOverviewMode}
                    onLayerOverview={showLayerOverview}
                    onTourPrevious={() => goLearnTourStep(tourIndex - 1)}
                    onTourNext={() => goLearnTourStep(tourIndex + 1)}
                    onTourEnd={endLearnTour}
                />
            )}
            sidebar={(
                <CardsSidebar
                    model={model}
                    locale={locale}
                    selection={selectedSelection}
                    activeLayerId={activeLayerId}
                    personaMode={personaMode}
                    tourActive={tourActive}
                    tourIndex={tourIndex}
                    trailItems={trailItems}
                    onStartTour={() => goLearnTourStep(0)}
                    onTourStep={goLearnTourStep}
                    onTourPrevious={() => goLearnTourStep(tourIndex - 1)}
                    onTourNext={() => goLearnTourStep(tourIndex + 1)}
                    onTourEnd={endLearnTour}
                    onReveal={revealNode}
                    onOpenCode={openCodeViewer}
                    onOpenPathFinder={openPathFinder}
                    onOpenFilters={() => setFilterPanelOpen(true)}
                    onClearTrail={clearTrail}
                />
            )}
            dock={codeViewerSelection && !codeViewerExpanded ? (
                <div className={styles.codeViewerDock}>
                    <CardsCodeViewer
                        projectId={projectId}
                        selection={codeViewerSelection}
                        locale={locale}
                        onClose={closeCodeViewer}
                        onExpand={expandCodeViewer}
                    />
                </div>
            ) : null}
            modal={codeViewerSelection && codeViewerExpanded ? (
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
            ) : null}
            overlay={(
                <>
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
                    {helpOpen && (
                        <CardsHelpOverlay
                            locale={locale}
                            shortcuts={helpShortcuts}
                            onClose={closeHelp}
                            onStartOnboarding={() => {
                                closeHelp()
                                openOnboarding()
                            }}
                        />
                    )}
                </>
            )}
            commandPalette={(
                <CardsCommandPalette
                    locale={locale}
                    open={commandPaletteOpen}
                    actions={commandActions}
                    onClose={closeCommandPalette}
                />
            )}
        />
    )
}
