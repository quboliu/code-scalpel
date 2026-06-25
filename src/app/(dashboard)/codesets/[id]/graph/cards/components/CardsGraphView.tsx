'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ReactFlowProvider, useReactFlow, type Node, type Viewport } from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import styles from '../cards.module.css'
import { CardsCodeViewer } from './CardsCodeViewer'
import { CardsCommandPalette } from './CardsCommandPalette'
import { CardsDashboardShell } from './CardsDashboardShell'
import { CardsDomainGraphCanvas } from './CardsDomainGraphCanvas'
import { CardsGraphCanvas } from './CardsGraphCanvas'
import { CardsHeader } from './CardsHeader'
import { CardsHelpOverlay } from './CardsHelpOverlay'
import { CardsKnowledgeGraphCanvas } from './CardsKnowledgeGraphCanvas'
import { CardsMobileControls } from './CardsMobileControls'
import type { CardsMobileTab } from './CardsMobileDashboardShell'
import { CardsOnboardingOverlay } from './CardsOnboardingOverlay'
import { CardsPathFinderModal } from './CardsPathFinderModal'
import { CardsSearchBar } from './CardsSearchBar'
import { CardsSidebar, type CardsSidebarTab } from './CardsSidebar'
import { CardsWarningBanner } from './CardsWarningBanner'
import { useCardsCodeViewer } from './hooks/useCardsCodeViewer'
import { useCardsDashboardChrome } from './hooks/useCardsDashboardChrome'
import { useCardsDiffOverlay } from './hooks/useCardsDiffOverlay'
import { useCardsFilters } from './hooks/useCardsFilters'
import { useCardsIsMobile } from './hooks/useCardsIsMobile'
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
    type CardsGraphIssue,
    type CardsGraphModel,
    type CardsNodeData,
    type CardsSelection,
} from '../lib/cardsModel'
import type { CardsLocale, CardsLocaleCode } from '../lib/locales'
import {
    buildAdjacency,
    buildSearchHits,
    buildSearchResults,
    buildVisibleEdges,
    decorateEdge,
    expandedSymbolPosition,
    focusVisibleGraph,
    isEdgeAllowedByFilters,
    isNodeAllowedByFilters,
    isNodeVisibleInPackageDetail,
    localSelectedEdges,
    localSelectedNodes,
} from '../lib/cardsVisibleGraph'
import { localizedNodeData } from '../lib/cardsNodeLocalization'
import { buildCardsHelpShortcuts } from '../lib/cardsShortcutRegistry'
import { buildCardsCommandActions } from '../lib/cardsCommandRegistry'
import { buildCardsKnowledgeGraph, type CardsKnowledgeGraph } from '../lib/cardsKnowledgeGraph'
import type { CardsDomainGraph } from '../lib/cardsDomainGraph'
import { buildCardsKnowledgeSearchHits, buildCardsKnowledgeSearchResults } from '../lib/cardsKnowledgeSearch'
import { buildCardsDomainSearchResults } from '../lib/cardsDomainSearch'
import { buildCardsKnowledgeSourceBadge } from '../lib/cardsKnowledgeSourceBadge'
import {
    buildCardsDomainTourSteps,
    buildCardsKnowledgeTourSteps,
    buildCardsTourSteps,
    type CardsTourNodeRef,
    type CardsTourReference,
} from '../lib/cardsTour'
import { shouldAutoExpandFilesOnZoom } from '../lib/cardsZoomExpand'
import type { CardsGraphViewMode, PathFinderRevealRequest } from '../lib/cardsViewTypes'
import {
    buildDomainPathSource,
    buildKnowledgePathSource,
    buildStructuralPathSource,
    buildUnsupportedPathSource,
    resolveSelectedPathNodeId,
    type CardsPathSource,
} from '../lib/cardsPathFinder'
import { appendCardsRuntimeIssues } from '../lib/cardsRuntimeIssues'
import type { CardsUaDomainSourceStatus } from '../lib/cardsUaDomainApi'
import type { CardsUaKnowledgeSourceStatus } from '../lib/cardsUaKnowledgeApi'
import { copyTextToClipboard } from '../lib/cardsClipboard'
import { buildCardsChatContextPrompt } from '../lib/cardsChatContext'
import { expandedFileIdsForCardsDetailLevel, isFunctionSymbolKind, shouldPromoteRevealToSymbolDetailLevel } from '../lib/cardsDetailLevel'
import { buildCardsLayerContainerSlice } from '../lib/cardsLayerContainers'
import { cardsContainerIdsInViewport, type CardsViewportBounds } from '../lib/cardsContainerViewport'
import {
    findCardsContainerForChildNode,
    packageNodeIdForCardsSelection,
    propagateCardsContainerSearchHits,
} from '../lib/cardsContainerSearch'

interface Props {
    projectId: string
    model: CardsGraphModel
    locale: CardsLocale
    localeCode: CardsLocaleCode
    onLocaleChange: (localeCode: CardsLocaleCode) => void
    nativeKnowledgeGraph?: CardsKnowledgeGraph | null
    nativeDomainGraph?: CardsDomainGraph | null
    domainSourceStatus?: CardsUaDomainSourceStatus
    domainSourceIssues?: CardsGraphIssue[]
    knowledgeSourceStatus?: CardsUaKnowledgeSourceStatus
    knowledgeSourceIssues?: CardsGraphIssue[]
    viewSwitch?: ReactNode
}

export default function CardsGraphView(props: Props) {
    return (
        <ReactFlowProvider>
            <CardsGraphViewInner {...props} />
        </ReactFlowProvider>
    )
}

function CardsGraphViewInner({
    projectId,
    model,
    locale,
    localeCode,
    onLocaleChange,
    nativeKnowledgeGraph,
    nativeDomainGraph,
    domainSourceStatus = 'missing',
    domainSourceIssues = [],
    knowledgeSourceStatus = 'missing',
    knowledgeSourceIssues = [],
    viewSwitch,
}: Props) {
    const { fitView } = useReactFlow()
    const {
        theme,
        themeConfig,
        activePreset,
        activeAccent,
        presets,
        setTheme,
        setPreset,
        setAccent,
        setHeadingFont,
        helpOpen,
        openHelp,
        closeHelp,
        commandPaletteOpen,
        openCommandPalette,
        closeCommandPalette,
        exportMenuOpen,
        setExportMenuOpen,
    } = useCardsDashboardChrome()
    const [graphViewMode, setGraphViewMode] = useState<CardsGraphViewMode>('structural')
    const {
        selectedNodeId,
        activeLayerId,
        activePackageId,
        activeLayer,
        activePackage,
        navigationContext,
        navigationHistory,
        canGoHistoryBack,
        sliceKey,
        expandedFileIds,
        selectedSelection,
        clearSelection,
        showProjectOverview,
        showLayerOverview,
        focusProjectNode,
        syncGraphViewMode,
        goBack,
        goHistoryBack,
        goHistoryIndex,
        revealSelection,
        revealNode,
        expandFilesForPackage,
        onNodeClick,
    } = useCardsNavigation(model, graphViewMode, setGraphViewMode)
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
    } = useCardsPathFinder(graphViewMode)
    const {
        filters,
        detailLevel,
        filterPanelOpen,
        setFilterPanelOpen,
        availableEdgeCategories,
        hasActiveFilters,
        resetFilters,
        updateFilters,
        toggleNodeKindFilter,
        applyDetailLevel,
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
        overlay: diffOverlay,
        changedFiles,
        changedNodeIds,
        affectedNodeIds,
        applyChangedFilesText,
        clearChangedFiles,
        toggleDiffMode,
    } = useCardsDiffOverlay(model)
    const {
        personaMode,
        setOverviewMode,
        setLearnMode,
        setDeepDiveMode,
    } = useCardsPersonaMode()
    const changeGraphViewMode = useCallback((nextMode: CardsGraphViewMode) => {
        syncGraphViewMode(nextMode)
        setGraphViewMode(nextMode)
    }, [syncGraphViewMode])
    const projectedKnowledgeGraph = useMemo(() => buildCardsKnowledgeGraph(model), [model])
    const knowledgeGraph = nativeKnowledgeGraph && nativeKnowledgeGraph.stats.nodes > 0
        ? nativeKnowledgeGraph
        : projectedKnowledgeGraph
    const domainGraph = domainSourceStatus === 'loaded' && nativeDomainGraph && nativeDomainGraph.stats.nodes > 0
        ? nativeDomainGraph
        : null
    const knowledgeSourceBadge = useMemo(
        () => buildCardsKnowledgeSourceBadge(knowledgeSourceStatus, knowledgeGraph, locale),
        [knowledgeGraph, knowledgeSourceStatus, locale],
    )
    const structuralTourSteps = useMemo(() => buildCardsTourSteps(model, locale), [locale, model])
    const knowledgeTourSteps = useMemo(() => buildCardsKnowledgeTourSteps(knowledgeGraph, locale), [knowledgeGraph, locale])
    const domainTourSteps = useMemo(() => (
        domainGraph ? buildCardsDomainTourSteps(domainGraph, locale) : []
    ), [domainGraph, locale])
    const activeTourSteps = graphViewMode === 'knowledge'
        ? knowledgeTourSteps
        : graphViewMode === 'domain'
            ? domainTourSteps
            : structuralTourSteps
    const focusTourNode = useCallback((target: CardsTourNodeRef | null) => {
        if (!target) {
            focusProjectNode(null)
            return
        }
        if (target.source !== graphViewMode) return
        focusProjectNode(target.nodeId)
    }, [focusProjectNode, graphViewMode])
    const { trailItems, clearTrail } = useCardsReadingTrail({
        selection: selectedSelection,
        activeLayer,
        activePackage,
        locale,
    })
    const {
        showOnboarding,
        stepIndex: onboardingStepIndex,
        openOnboarding,
        closeOnboarding,
        dismissOnboarding,
        setOnboardingStep,
    } = useCardsOnboarding(locale.onboarding.length)
    const {
        tourActive,
        tourIndex,
        tourHighlightedNodeIds,
        goTourStep,
        nextTourStep,
        previousTourStep,
        endTour,
    } = useCardsTour(graphViewMode, activeTourSteps, focusTourNode)
    const isMobile = useCardsIsMobile()
    const [mobileTab, setMobileTab] = useState<CardsMobileTab>('graph')
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
    const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null)
    const [showFunctionsInSymbolView, setShowFunctionsInSymbolView] = useState(true)
    const [pendingPathReveal, setPendingPathReveal] = useState<PathFinderRevealRequest | null>(null)
    const [runtimeIssues, setRuntimeIssues] = useState<CardsGraphIssue[]>([])
    const [expandedLayerContainerIdsByLayer, setExpandedLayerContainerIdsByLayer] = useState<Record<string, string[]>>({})
    const [pendingContainerFocusId, setPendingContainerFocusId] = useState<string | null>(null)
    const previousUserZoomRef = useRef<number | null>(null)
    const previousContainerZoomRef = useRef<number | null>(null)
    const zoomExpandTimeoutRef = useRef<number | null>(null)
    const containerZoomExpandTimeoutRef = useRef<number | null>(null)
    const autoExpandedLayerContainerIdsByLayerRef = useRef<Record<string, Set<string>>>({})
    const manualCollapsedLayerContainerIdsByLayerRef = useRef<Record<string, Set<string>>>({})

    const openMobilePathFinder = useCallback(() => {
        setMobileDrawerOpen(false)
        openPathFinder()
    }, [openPathFinder])

    const openMobileHelp = useCallback(() => {
        setMobileDrawerOpen(false)
        openHelp()
    }, [openHelp])

    useEffect(() => {
        if (isMobile && selectedNodeId) setMobileTab('info')
    }, [isMobile, selectedNodeId])

    useEffect(() => {
        previousUserZoomRef.current = null
        previousContainerZoomRef.current = null
        if (zoomExpandTimeoutRef.current !== null) {
            window.clearTimeout(zoomExpandTimeoutRef.current)
            zoomExpandTimeoutRef.current = null
        }
        if (containerZoomExpandTimeoutRef.current !== null) {
            window.clearTimeout(containerZoomExpandTimeoutRef.current)
            containerZoomExpandTimeoutRef.current = null
        }
    }, [activeLayerId, activePackage?.id])
    useEffect(() => {
        setPendingContainerFocusId(null)
    }, [activeLayerId, activePackageId])

    useEffect(() => {
        return () => {
            if (zoomExpandTimeoutRef.current !== null) {
                window.clearTimeout(zoomExpandTimeoutRef.current)
            }
            if (containerZoomExpandTimeoutRef.current !== null) {
                window.clearTimeout(containerZoomExpandTimeoutRef.current)
            }
        }
    }, [])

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

    const copySearchChatContext = useCallback(async () => {
        await copyTextToClipboard(buildCardsChatContextPrompt(model, query, locale, searchMode))
    }, [locale, model, query, searchMode])

    const toggleFunctionsInSymbolView = useCallback(() => {
        setShowFunctionsInSymbolView((prev) => !prev)
    }, [])

    const toggleFilterPanel = useCallback(() => {
        setFilterPanelOpen((open) => !open)
    }, [setFilterPanelOpen])

    const toggleExportMenu = useCallback(() => {
        setExportMenuOpen((open) => !open)
    }, [setExportMenuOpen])

    const closeExportMenu = useCallback(() => {
        setExportMenuOpen(false)
    }, [setExportMenuOpen])

    const togglePathFinder = useCallback(() => {
        if (pathFinderOpen) closePathFinder()
        else openPathFinder()
    }, [closePathFinder, openPathFinder, pathFinderOpen])

    useCardsKeyboardShortcuts({
        filterPanelOpen,
        closeFilterPanel,
        pathFinderOpen,
        closePathFinder,
        openPathFinder: togglePathFinder,
        exportMenuOpen,
        closeExportMenu,
        codeViewerExpanded,
        collapseCodeViewer,
        hasCodeViewerSelection: !!codeViewerSelection,
        hasSelectedNode: !!selectedNodeId,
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
        canGoBack: Boolean(activePackageId || activeLayerId),
        goBack,
        tourActive,
        onTourPrevious: previousTourStep,
        onTourNext: nextTourStep,
        toggleDiffMode,
        toggleFilterPanel,
        toggleExportMenu,
    })

    const graphSlice = useMemo(() => {
        if (activePackageId) return model.detailByPackage.get(activePackageId) ?? { nodes: [], edges: [] }
        if (activeLayerId) return model.packageOverviewByLayer.get(activeLayerId) ?? { nodes: [], edges: [] }
        return { nodes: model.overviewNodes, edges: model.overviewEdges }
    }, [activeLayerId, activePackageId, model.detailByPackage, model.overviewEdges, model.overviewNodes, model.packageOverviewByLayer])
    const activeExpandedLayerContainerIds = useMemo(() => (
        new Set(activeLayerId ? expandedLayerContainerIdsByLayer[activeLayerId] ?? [] : [])
    ), [activeLayerId, expandedLayerContainerIdsByLayer])
    const toggleLayerContainer = useCallback((containerId: string) => {
        if (!activeLayerId) return
        setExpandedLayerContainerIdsByLayer((current) => {
            const nextIds = new Set(current[activeLayerId] ?? [])
            if (nextIds.has(containerId)) {
                nextIds.delete(containerId)
                autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId]?.delete(containerId)
                const manualCollapsed = manualCollapsedLayerContainerIdsByLayerRef.current[activeLayerId] ?? new Set<string>()
                manualCollapsed.add(containerId)
                manualCollapsedLayerContainerIdsByLayerRef.current[activeLayerId] = manualCollapsed
            } else {
                nextIds.add(containerId)
                autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId]?.delete(containerId)
                manualCollapsedLayerContainerIdsByLayerRef.current[activeLayerId]?.delete(containerId)
                setPendingContainerFocusId(containerId)
            }
            return {
                ...current,
                [activeLayerId]: Array.from(nextIds).sort((a, b) => a.localeCompare(b)),
            }
        })
    }, [activeLayerId])
    const clearPendingContainerFocus = useCallback(() => setPendingContainerFocusId(null), [])
    const visibleGraphSlice = useMemo(() => {
        return buildCardsLayerContainerSlice(graphSlice.nodes, graphSlice.edges, {
            enabled: !!activeLayerId && !activePackageId,
            activeLayerId,
            expandedContainerIds: activeExpandedLayerContainerIds,
            onToggleContainer: toggleLayerContainer,
        })
    }, [activeExpandedLayerContainerIds, activeLayerId, activePackageId, graphSlice.edges, graphSlice.nodes, toggleLayerContainer])
    const q = query.trim().toLowerCase()
    const structuralSearchResultLimit = useMemo(() => (
        Math.max(5, model.packages.length + model.files.length + model.symbols.length)
    ), [model.files.length, model.packages.length, model.symbols.length])
    const structuralSearchResults = useMemo(() => (
        graphViewMode !== 'structural'
            ? []
            : buildSearchResults(model, q, locale, searchMode, structuralSearchResultLimit)
    ), [graphViewMode, locale, model, q, searchMode, structuralSearchResultLimit])
    const structuralSearchState = useMemo(() => {
        if (graphViewMode !== 'structural') {
            return {
                hitIds: new Set<string>(),
                containerHitCounts: new Map<string, number>(),
            }
        }
        const visibleHits = buildSearchHits(model, q, visibleGraphSlice.nodes, searchMode)
        if (!activeLayerId || activePackageId || q.length === 0) {
            return {
                hitIds: visibleHits,
                containerHitCounts: new Map<string, number>(),
            }
        }
        const rawHitIds = buildSearchHits(model, q, graphSlice.nodes, searchMode)
        for (const result of structuralSearchResults) {
            const packageNodeId = packageNodeIdForCardsSelection(result.selection)
            if (packageNodeId) rawHitIds.add(packageNodeId)
        }
        return propagateCardsContainerSearchHits(visibleGraphSlice.nodes, visibleHits, rawHitIds)
    }, [activeLayerId, activePackageId, graphSlice.nodes, graphViewMode, model, q, searchMode, structuralSearchResults, visibleGraphSlice.nodes])
    const searchHits = structuralSearchState.hitIds
    const containerSearchHitCounts = structuralSearchState.containerHitCounts
    const knowledgeSearchHits = useMemo(() => (
        graphViewMode === 'knowledge'
            ? buildCardsKnowledgeSearchHits(knowledgeGraph, q, searchMode)
            : new Set<string>()
    ), [graphViewMode, knowledgeGraph, q, searchMode])
    const domainSearchSource = useMemo(() => ({
        graph: domainGraph,
        model,
        locale,
    }), [domainGraph, locale, model])
    const domainSearchResults = useMemo(() => (
        graphViewMode === 'domain'
            ? buildCardsDomainSearchResults(domainSearchSource, q, searchMode)
            : []
    ), [domainSearchSource, graphViewMode, q, searchMode])
    const searchResults = useMemo(() => (
        graphViewMode === 'knowledge'
            ? buildCardsKnowledgeSearchResults(knowledgeGraph, q, locale, searchMode)
            : graphViewMode === 'domain'
                ? domainSearchResults
                : structuralSearchResults.slice(0, 5)
    ), [domainSearchResults, graphViewMode, knowledgeGraph, locale, q, searchMode, structuralSearchResults])
    const graphNodeById = useMemo(() => new Map(visibleGraphSlice.nodes.map((node) => [node.id, node])), [visibleGraphSlice.nodes])
    const detailExpandedFileIds = useMemo(() => {
        return expandedFileIdsForCardsDetailLevel(detailLevel, activePackage, expandedFileIds)
    }, [activePackage, detailLevel, expandedFileIds])
    const viewLabel = activePackage
        ? locale.common.packageDetail
        : activeLayer
            ? locale.common.layerPackages
            : locale.common.projectOverviewView
    const helpShortcuts = useMemo(() => buildCardsHelpShortcuts(locale), [locale])
    const allIssues = useMemo(
        () => [...model.issues, ...knowledgeSourceIssues, ...domainSourceIssues, ...runtimeIssues],
        [domainSourceIssues, knowledgeSourceIssues, model.issues, runtimeIssues],
    )
    const knowledgeSelection = useMemo(() => {
        if (graphViewMode !== 'knowledge' || !selectedNodeId) return null
        return knowledgeGraph.nodeById.get(selectedNodeId) ?? null
    }, [graphViewMode, knowledgeGraph.nodeById, selectedNodeId])
    const structuralSelection = graphViewMode === 'structural' ? selectedSelection : null
    const domainSelection = useMemo(() => {
        if (graphViewMode !== 'domain' || !domainGraph || !selectedNodeId) return null
        return domainGraph.nodeById.get(selectedNodeId)
            ?? domainGraph.nodes.find((node) => node.data.sourceNodeId === selectedNodeId)
            ?? null
    }, [domainGraph, graphViewMode, selectedNodeId])
    const revealKnowledgeNode = useCallback((nodeId: string) => {
        focusProjectNode(nodeId)
    }, [focusProjectNode])
    const revealDomainNode = useCallback((nodeId: string) => {
        focusProjectNode(nodeId)
    }, [focusProjectNode])
    const appendRuntimeIssues = useCallback((issues: CardsGraphIssue[]) => {
        setRuntimeIssues((current) => appendCardsRuntimeIssues(current, issues))
    }, [])
    const expandLayerContainerForSelection = useCallback((selection: CardsSelection) => {
        if (selection.kind !== 'package') return
        const layer = model.layerByPackage.get(selection.id)
        if (!layer) return
        const layerSlice = model.packageOverviewByLayer.get(layer.id)
        if (!layerSlice) return
        const expandedContainerIds = new Set(expandedLayerContainerIdsByLayer[layer.id] ?? [])
        const containerSlice = buildCardsLayerContainerSlice(layerSlice.nodes, layerSlice.edges, {
            enabled: true,
            activeLayerId: layer.id,
            expandedContainerIds,
        })
        const container = findCardsContainerForChildNode(containerSlice.nodes, selection.nodeId)
        const containerId = typeof container?.data.containerId === 'string' ? container.data.containerId : null
        if (!containerId || expandedContainerIds.has(containerId)) return
        setExpandedLayerContainerIdsByLayer((current) => {
            const nextIds = new Set(current[layer.id] ?? [])
            if (nextIds.has(containerId)) return current
            nextIds.add(containerId)
            return {
                ...current,
                [layer.id]: Array.from(nextIds).sort((a, b) => a.localeCompare(b)),
            }
        })
    }, [expandedLayerContainerIdsByLayer, model.layerByPackage, model.packageOverviewByLayer])
    const revealSelectionWithDetail = useCallback((selection: CardsSelection, nodeId = selection.nodeId) => {
        if (shouldPromoteRevealToSymbolDetailLevel(selection)) applyDetailLevel('symbol')
        expandLayerContainerForSelection(selection)
        revealSelection(selection, nodeId)
    }, [applyDetailLevel, expandLayerContainerForSelection, revealSelection])
    const revealNodeWithDetail = useCallback((nodeId: string) => {
        const selection = model.nodeToSelection.get(nodeId)
        if (selection) {
            revealSelectionWithDetail(selection, nodeId)
            return
        }
        revealNode(nodeId)
    }, [model.nodeToSelection, revealNode, revealSelectionWithDetail])
    const revealTourReference = useCallback((reference: CardsTourReference) => {
        if (reference.source !== graphViewMode) return
        if (reference.source === 'structural') {
            revealNodeWithDetail(reference.nodeId)
            return
        }
        if (reference.source === 'knowledge') {
            if (knowledgeGraph.nodeById.has(reference.nodeId)) focusProjectNode(reference.nodeId)
            return
        }
        if (domainGraph?.nodeById.has(reference.nodeId)) {
            focusProjectNode(reference.nodeId)
        }
    }, [domainGraph, focusProjectNode, graphViewMode, knowledgeGraph.nodeById, revealNodeWithDetail])

    const baseNodes = useMemo(() => {
        return visibleGraphSlice.nodes.map((node) => {
            const kind = node.data.kind
            const selection = model.nodeToSelection.get(node.id)
            const visibleByFilter = isNodeAllowedByFilters(node, selection, filters, model)
            const visibleByContainer = isNodeVisibleInPackageDetail(node, selection, !!activePackageId, detailExpandedFileIds)
            const hiddenByFnToggle = !showFunctionsInSymbolView
                && node.data.kind === 'symbol'
                && selection?.kind === 'symbol'
                && isFunctionSymbolKind(selection.symbol.kind)
            const isExpandedFile = selection?.kind === 'file' && detailExpandedFileIds.has(selection.file.id)
            const isExpanded = node.data.kind === 'container' ? Boolean(node.data.isExpanded) : isExpandedFile
            const searchHitCount = containerSearchHitCounts.get(node.id) ?? 0
            const position = selection?.kind === 'symbol' && selection.file && detailExpandedFileIds.has(selection.file.id)
                ? expandedSymbolPosition(selection.symbol, selection.file, graphNodeById.get(selection.file.nodeId))
                : node.position
            const next: Node<CardsNodeData> = {
                ...node,
                position,
                hidden: !visibleByFilter || !visibleByContainer || hiddenByFnToggle,
                selected: false,
                data: {
                    ...localizedNodeData(node, selection, locale, {
                        isExpanded,
                        isPackageDetail: !!activePackageId,
                    }),
                    isExpanded,
                    isSelected: false,
                    isNeighbor: false,
                    isSearchHit: false,
                    isPathHit: false,
                    isDiffChanged: false,
                    isDiffAffected: false,
                    isDimmed: false,
                    searchHitCount,
                },
            }
            return next
        })
    }, [activePackageId, containerSearchHitCounts, detailExpandedFileIds, filters, graphNodeById, locale, model, showFunctionsInSymbolView, visibleGraphSlice.nodes])

    const visibleNodeIds = useMemo(() => new Set(baseNodes.filter((n) => !n.hidden).map((n) => n.id)), [baseNodes])
    useEffect(() => {
        if (!selectedNodeId) return
        if (graphViewMode === 'knowledge') {
            if (knowledgeGraph.nodeById.has(selectedNodeId)) return
            clearSelection()
            return
        }
        if (graphViewMode === 'domain') {
            if (!domainGraph) {
                if (visibleNodeIds.has(selectedNodeId)) return
                clearSelection()
                return
            }
            if (domainGraph.nodeById.has(selectedNodeId)) return
            if (domainGraph.nodes.some((node) => node.data.sourceNodeId === selectedNodeId)) return
            clearSelection()
            return
        }
        if (!visibleNodeIds.has(selectedNodeId)) clearSelection()
    }, [clearSelection, domainGraph, graphViewMode, knowledgeGraph.nodeById, selectedNodeId, visibleNodeIds])
    useEffect(() => {
        if (focusedNodeId && selectedNodeId && focusedNodeId !== selectedNodeId) setFocusedNodeId(null)
    }, [focusedNodeId, selectedNodeId])
    const edgeFilteredGraphEdges = useMemo(() => {
        return visibleGraphSlice.edges.filter((edge) => isEdgeAllowedByFilters(edge, filters))
    }, [filters, visibleGraphSlice.edges])
    const displayGraphEdges = useMemo(() => {
        return buildVisibleEdges(edgeFilteredGraphEdges, model, detailExpandedFileIds, visibleNodeIds, !!activePackageId)
    }, [activePackageId, detailExpandedFileIds, edgeFilteredGraphEdges, model, visibleNodeIds])
    const focusedGraph = useMemo(() => focusVisibleGraph(baseNodes, displayGraphEdges, focusedNodeId), [baseNodes, displayGraphEdges, focusedNodeId])
    useEffect(() => {
        if (focusedNodeId && !focusedGraph.focusedNodeVisible) setFocusedNodeId(null)
    }, [focusedGraph.focusedNodeVisible, focusedNodeId])
    const viewNodes = focusedGraph.nodes
    const viewEdges = focusedGraph.edges
    const localAdjacency = useMemo(() => buildAdjacency(viewEdges), [viewEdges])
    const selectionNodes = useMemo(() => localSelectedNodes(localAdjacency.neighborsByNode, selectedNodeId), [localAdjacency.neighborsByNode, selectedNodeId])
    const selectionEdges = useMemo(() => localSelectedEdges(localAdjacency.edgeIdsByNode, selectedNodeId), [localAdjacency.edgeIdsByNode, selectedNodeId])
    const pathFinderCandidates = useMemo(() => viewNodes.filter((node) => !node.hidden), [viewNodes])
    const pathFinderSource = useMemo<CardsPathSource>(() => {
        if (graphViewMode === 'knowledge') return buildKnowledgePathSource(knowledgeGraph, locale)
        if (graphViewMode === 'domain' && domainGraph) return buildDomainPathSource(domainGraph, locale)
        if (graphViewMode === 'domain') {
            return buildUnsupportedPathSource(
                'domain',
                locale.pathFinder.domainSource,
                locale.pathFinder.domainUnsupported,
            )
        }
        return buildStructuralPathSource(pathFinderCandidates, viewEdges, locale)
    }, [domainGraph, graphViewMode, knowledgeGraph, locale, pathFinderCandidates, viewEdges])
    const pathFinderSelectedNodeId = useMemo(
        () => resolveSelectedPathNodeId(pathFinderSource, selectedNodeId),
        [pathFinderSource, selectedNodeId],
    )
    const tourHighlightedNodeSet = useMemo(() => new Set(tourHighlightedNodeIds), [tourHighlightedNodeIds])

    const nodes = useMemo(() => {
        const hasSelection = !!selectedNodeId
        const hasSearch = q.length > 0
        return viewNodes.map((node) => {
            const kind = node.data.kind
            const isSelected = node.id === selectedNodeId
            const isNeighbor = !isSelected && selectionNodes.has(node.id)
            const isSearchHit = hasSearch && searchHits.has(node.id)
            const isPathHit = pathFinderNodeIds.has(node.id)
            const isTourHit = tourHighlightedNodeSet.has(node.id)
            const isDiffChanged = diffMode && changedNodeIds.has(node.id)
            const isDiffAffected = diffMode && !isDiffChanged && affectedNodeIds.has(node.id)
            const isSearchDimmed = hasSearch && !searchHits.has(node.id) && kind !== 'package'
            const isSelectionDimmed = hasSelection && !selectionNodes.has(node.id)
            const isDiffDimmed = diffMode && !isDiffChanged && !isDiffAffected
            return {
                ...node,
                selected: isSelected,
                data: {
                    ...node.data,
                    isSelected,
                    isNeighbor,
                    isSearchHit,
                    isPathHit,
                    isTourHit,
                    isDiffChanged,
                    isDiffAffected,
                    isDimmed: isSearchDimmed || isSelectionDimmed || isDiffDimmed,
                },
            }
        })
    }, [affectedNodeIds, changedNodeIds, diffMode, pathFinderNodeIds, q.length, searchHits, selectedNodeId, selectionNodes, tourHighlightedNodeSet, viewNodes])

    const edges = useMemo(() => {
        const hasSelection = !!selectedNodeId
        return viewEdges.map((edge) => decorateEdge(edge, hasSelection, selectionEdges.has(edge.id), pathFinderEdgeIds.has(edge.id)))
    }, [pathFinderEdgeIds, selectedNodeId, selectionEdges, viewEdges])

    const onPaneClick = useCallback(() => clearSelection(), [clearSelection])

    const handleViewportMoveStart = useCallback((event: MouseEvent | TouchEvent | null, viewport: Viewport) => {
        if (event === null || !activePackage) return
        if (zoomExpandTimeoutRef.current !== null) {
            window.clearTimeout(zoomExpandTimeoutRef.current)
            zoomExpandTimeoutRef.current = null
        }
        previousUserZoomRef.current = viewport.zoom
    }, [activePackage])

    const handleLayerContainerZoom = useCallback((viewport: Viewport, bounds?: CardsViewportBounds) => {
        if (!activeLayerId || activePackageId || !bounds) return
        const previousZoom = previousContainerZoomRef.current
        previousContainerZoomRef.current = viewport.zoom
        if (previousZoom === null) return
        if (containerZoomExpandTimeoutRef.current !== null) window.clearTimeout(containerZoomExpandTimeoutRef.current)
        containerZoomExpandTimeoutRef.current = window.setTimeout(() => {
            if (viewport.zoom > 1) {
                const visibleContainerIds = cardsContainerIdsInViewport(visibleGraphSlice.nodes, viewport, bounds)
                if (visibleContainerIds.length === 0) return
                setExpandedLayerContainerIdsByLayer((current) => {
                    const currentIds = new Set(current[activeLayerId] ?? [])
                    const autoExpanded = autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId] ?? new Set<string>()
                    const manualCollapsed = manualCollapsedLayerContainerIdsByLayerRef.current[activeLayerId] ?? new Set<string>()
                    let changed = false
                    for (const containerId of visibleContainerIds) {
                        if (manualCollapsed.has(containerId) || currentIds.has(containerId)) continue
                        currentIds.add(containerId)
                        autoExpanded.add(containerId)
                        changed = true
                    }
                    if (!changed) return current
                    autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId] = autoExpanded
                    return {
                        ...current,
                        [activeLayerId]: Array.from(currentIds).sort((a, b) => a.localeCompare(b)),
                    }
                })
                return
            }

            if (viewport.zoom >= 0.6) return
            const autoExpanded = autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId]
            manualCollapsedLayerContainerIdsByLayerRef.current[activeLayerId] = new Set<string>()
            if (!autoExpanded || autoExpanded.size === 0) return
            setExpandedLayerContainerIdsByLayer((current) => {
                const currentIds = new Set(current[activeLayerId] ?? [])
                let changed = false
                for (const containerId of Array.from(autoExpanded)) {
                    if (!currentIds.delete(containerId)) continue
                    changed = true
                }
                autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId] = new Set<string>()
                if (!changed) return current
                return {
                    ...current,
                    [activeLayerId]: Array.from(currentIds).sort((a, b) => a.localeCompare(b)),
                }
            })
        }, 180)
    }, [activeLayerId, activePackageId, visibleGraphSlice.nodes])

    const handleViewportMove = useCallback((event: MouseEvent | TouchEvent | null, viewport: Viewport, bounds?: CardsViewportBounds) => {
        handleLayerContainerZoom(viewport, bounds)
        if (event === null || !activePackage) return
        if (zoomExpandTimeoutRef.current !== null) window.clearTimeout(zoomExpandTimeoutRef.current)
        const previousZoom = previousUserZoomRef.current
        previousUserZoomRef.current = viewport.zoom
        zoomExpandTimeoutRef.current = window.setTimeout(() => {
            const shouldExpand = shouldAutoExpandFilesOnZoom({
                hasActivePackage: true,
                previousZoom,
                nextZoom: viewport.zoom,
                totalFiles: activePackage.files.length,
                expandedFiles: expandedFileIds.size,
            })
            if (!shouldExpand) return
            const missingFileIds = activePackage.files
                .map((file) => file.id)
                .filter((fileId) => !expandedFileIds.has(fileId))
            expandFilesForPackage(activePackage.id, missingFileIds)
        }, 180)
    }, [activePackage, expandFilesForPackage, expandedFileIds, handleLayerContainerZoom])

    const fitCurrentView = useCallback(() => {
        fitView({ duration: 450, padding: 0.18 })
    }, [fitView])

    const commandActions = useMemo(() => buildCardsCommandActions({
        locale,
        localeCode,
        theme,
        activeView: graphViewMode,
        setGraphViewMode,
        openSearch: openSearchInput,
        openFilter: () => setFilterPanelOpen(true),
        openPathFinder,
        openExportMenu: () => setExportMenuOpen(true),
        startCurrentTour: () => goLearnTourStep(0),
        fitCurrentView,
        showOverview: showOverviewMode,
        openHelp,
        onLocaleChange,
        setTheme,
    }), [
        fitCurrentView,
        graphViewMode,
        goLearnTourStep,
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
    }, [focusedNodeId, graphViewMode, resetPathFinderView, sliceKey])

    const handlePathFinderReveal = useCallback((request: PathFinderRevealRequest) => {
        setPendingPathReveal(request)
        if (graphViewMode !== request.source) changeGraphViewMode(request.source)
    }, [changeGraphViewMode, graphViewMode])

    useEffect(() => {
        if (!pendingPathReveal || graphViewMode !== pendingPathReveal.source) return

        setPendingPathReveal(null)
        if (pendingPathReveal.source === 'structural') {
            revealNodeWithDetail(pendingPathReveal.nodeId)
            return
        }
        focusProjectNode(pendingPathReveal.nodeId)
    }, [focusProjectNode, graphViewMode, pendingPathReveal, revealNodeWithDetail])

    const handleMobileSidebarTabChange = useCallback((tab: CardsSidebarTab) => {
        if (tab === 'info' || tab === 'files') setMobileTab(tab)
    }, [])

    const renderSidebar = (tab?: Extract<CardsSidebarTab, 'info' | 'files'>) => (
        <CardsSidebar
            model={model}
            locale={locale}
            selection={structuralSelection}
            knowledgeSelection={knowledgeSelection}
            knowledgeGraph={knowledgeGraph}
            domainSelection={domainSelection}
            domainGraph={domainGraph}
            tourSteps={activeTourSteps}
            activeLayerId={activeLayerId}
            navigationContext={navigationContext}
            navigationHistory={navigationHistory}
            diffOverlay={diffOverlay}
            personaMode={personaMode}
            tourActive={tourActive}
            tourIndex={tourIndex}
            trailItems={trailItems}
            onStartTour={() => goLearnTourStep(0)}
            onTourStep={goLearnTourStep}
            onTourPrevious={previousTourStep}
            onTourNext={nextTourStep}
            onTourEnd={endLearnTour}
            onHistoryBack={goHistoryBack}
            onHistoryPick={goHistoryIndex}
            onReveal={revealNodeWithDetail}
            onTourReveal={revealTourReference}
            onKnowledgeReveal={revealKnowledgeNode}
            onDomainReveal={revealDomainNode}
            onOpenCode={openCodeViewer}
            onOpenPathFinder={openPathFinder}
            onOpenFilters={() => setFilterPanelOpen(true)}
            focusedNodeId={focusedNodeId}
            onToggleFocus={(nodeId) => setFocusedNodeId((current) => current === nodeId ? null : nodeId)}
            onClearTrail={clearTrail}
            activeTab={tab}
            onActiveTabChange={tab ? handleMobileSidebarTabChange : undefined}
            showTabs={tab ? false : undefined}
        />
    )

    const headerNode = (
        <CardsHeader
            model={model}
            locale={locale}
            localeCode={localeCode}
            themeConfig={themeConfig}
            activePreset={activePreset}
            activeAccent={activeAccent}
            themePresets={presets}
            viewSwitch={viewSwitch}
            activeLayer={activeLayer}
            activePackage={activePackage}
            graphViewMode={graphViewMode}
            knowledgeGraph={knowledgeGraph}
            domainGraph={domainGraph}
            personaMode={personaMode}
            tourActive={tourActive}
            filters={filters}
            availableEdgeCategories={availableEdgeCategories}
            filterPanelOpen={filterPanelOpen}
            exportMenuOpen={exportMenuOpen}
            hasActiveFilters={hasActiveFilters}
            detailLevel={detailLevel}
            diffMode={diffMode}
            diffOverlay={diffOverlay}
            changedCount={changedNodeIds.size}
            affectedCount={affectedNodeIds.size}
            changedFiles={changedFiles}
            onOverview={showOverviewMode}
            onLearn={showLearnMode}
            onDeepDive={showDeepDiveMode}
            onGraphViewModeChange={changeGraphViewMode}
            onBack={goBack}
            onHistoryBack={goHistoryBack}
            canGoHistoryBack={canGoHistoryBack}
            onFitView={fitCurrentView}
            onDetailLevelChange={applyDetailLevel}
            showFunctionsInSymbolView={showFunctionsInSymbolView}
            onToggleFunctionsInSymbolView={toggleFunctionsInSymbolView}
            onToggleDiffMode={toggleDiffMode}
            onApplyChangedFiles={applyChangedFilesText}
            onClearChangedFiles={clearChangedFiles}
            onToggleNodeKind={toggleNodeKindFilter}
            onFilterPanelOpenChange={setFilterPanelOpen}
            onFilterUpdate={updateFilters}
            onFilterReset={resetFilters}
            onOpenPathFinder={openPathFinder}
            onExportMenuOpenChange={setExportMenuOpen}
            onLocaleChange={onLocaleChange}
            onPresetChange={setPreset}
            onAccentChange={setAccent}
            onHeadingFontChange={setHeadingFont}
            onOpenCommandPalette={openCommandPalette}
            onOpenHelp={openHelp}
        />
    )

    const searchNode = (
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
                if (result.selection) {
                    revealSelectionWithDetail(result.selection, result.nodeId)
                } else if (result.scope === 'knowledge') {
                    focusProjectNode(result.revealNodeId ?? result.nodeId)
                } else if (result.scope === 'domain') {
                    const revealNodeId = result.revealNodeId ?? result.nodeId
                    if (domainGraph?.nodeById.has(revealNodeId)) {
                        focusProjectNode(revealNodeId)
                    } else {
                        revealNodeWithDetail(revealNodeId)
                    }
                }
                closeSearch()
            }}
            onCopyContext={copySearchChatContext}
        />
    )

    const canvasNode = graphViewMode === 'domain' ? (
        <CardsDomainGraphCanvas
            model={model}
            locale={locale}
            filters={filters}
            selectedNodeId={selectedNodeId}
            nativeDomainGraph={domainGraph}
            onReveal={revealNodeWithDetail}
            onLayoutIssues={appendRuntimeIssues}
        />
    ) : graphViewMode === 'knowledge' ? (
        <section className={styles.flowWrap}>
            <CardsKnowledgeGraphCanvas
                nodes={knowledgeGraph.nodes}
                edges={knowledgeGraph.edges}
                selection={selectedNodeId}
                searchHitIds={knowledgeSearchHits}
                pathNodeIds={pathFinderNodeIds}
                pathEdgeIds={pathFinderEdgeIds}
                onSelect={(nodeId) => {
                    if (nodeId) focusProjectNode(nodeId)
                    else clearSelection()
                }}
                ariaLabel={locale.common.knowledge}
            />
            <div
                className={[
                    styles.knowledgeSourceBadge,
                    styles[`knowledgeSourceBadge_${knowledgeSourceBadge.tone}`],
                ].join(' ')}
                data-testid="ua-cards-knowledge-source-badge"
                data-source-tone={knowledgeSourceBadge.tone}
            >
                <span>{knowledgeSourceBadge.eyebrow}</span>
                <strong>{knowledgeSourceBadge.title}</strong>
                <em>{knowledgeSourceBadge.detail}</em>
            </div>
        </section>
    ) : (
        <CardsGraphCanvas
            nodes={nodes as CardsFlowNode[]}
            edges={edges as CardsFlowEdge[]}
            locale={locale}
            layers={model.layers}
            activeLayer={activeLayer}
            activePackage={activePackage}
            sliceKey={focusedNodeId ? `${sliceKey}:focus:${focusedNodeId}` : sliceKey}
            selectedNodeId={selectedNodeId}
            focusedNodeId={focusedNodeId}
            containerFocusNodeId={tourHighlightedNodeIds.length > 0 ? null : pendingContainerFocusId}
            tourHighlightedNodeIds={tourHighlightedNodeIds}
            viewLabel={viewLabel}
            selectedEdgeCount={selectionEdges.size}
            displayEdgeCount={viewEdges.length}
            tourActive={tourActive}
            tourLayerTitle={model.layers[tourIndex]?.title}
            onNodeClick={onNodeClick}
            onPaneClick={onPaneClick}
            onViewportMoveStart={handleViewportMoveStart}
            onViewportMove={handleViewportMove}
            onProjectOverview={showOverviewMode}
            onLayerOverview={showLayerOverview}
            onTourPrevious={previousTourStep}
            onTourNext={nextTourStep}
            onTourEnd={endLearnTour}
            onClearFocus={() => setFocusedNodeId(null)}
            onContainerFocusDone={clearPendingContainerFocus}
        />
    )

    const mobileTitle = activePackage?.title ?? activeLayer?.title ?? locale.common.appName
    const showCodeViewerDock = Boolean(codeViewerSelection && !codeViewerExpanded && !isMobile)
    const showCodeViewerModal = Boolean(codeViewerSelection && (codeViewerExpanded || isMobile))
    const closeCodeViewerModal = isMobile ? closeCodeViewer : collapseCodeViewer

    return (
        <CardsDashboardShell
            theme={theme}
            themeConfig={themeConfig}
            activePreset={activePreset}
            activeAccent={activeAccent}
            header={headerNode}
            search={searchNode}
            warning={<CardsWarningBanner issues={allIssues} locale={locale} />}
            canvas={canvasNode}
            sidebar={renderSidebar()}
            mobile={{
                title: mobileTitle,
                labels: {
                    menu: locale.mobile.menu,
                    search: locale.mobile.search,
                    close: locale.mobile.close,
                    graph: locale.mobile.graph,
                    info: locale.mobile.info,
                    files: locale.mobile.files,
                },
                activeTab: mobileTab,
                onTabChange: setMobileTab,
                drawerOpen: mobileDrawerOpen,
                onDrawerOpenChange: setMobileDrawerOpen,
                searchOpen,
                onSearchOpenChange: setSearchOpen,
                info: renderSidebar('info'),
                files: renderSidebar('files'),
                drawer: (
                    <CardsMobileControls
                        model={model}
                        locale={locale}
                        localeCode={localeCode}
                        themeConfig={themeConfig}
                        activePreset={activePreset}
                        activeAccent={activeAccent}
                        themePresets={presets}
                        activeLayer={activeLayer}
                        graphViewMode={graphViewMode}
                        knowledgeGraph={knowledgeGraph}
                        domainGraph={domainGraph}
                        personaMode={personaMode}
                        tourActive={tourActive}
                        filters={filters}
                        availableEdgeCategories={availableEdgeCategories}
                        filterPanelOpen={filterPanelOpen}
                        exportMenuOpen={exportMenuOpen}
                        hasActiveFilters={hasActiveFilters}
                        detailLevel={detailLevel}
                        diffMode={diffMode}
                        diffOverlay={diffOverlay}
                        changedCount={changedNodeIds.size}
                        affectedCount={affectedNodeIds.size}
                        changedFiles={changedFiles}
                        onOverview={showOverviewMode}
                        onLearn={showLearnMode}
                        onDeepDive={showDeepDiveMode}
                        onGraphViewModeChange={setGraphViewMode}
                        onDetailLevelChange={applyDetailLevel}
                        onToggleDiffMode={toggleDiffMode}
                        onApplyChangedFiles={applyChangedFilesText}
                        onClearChangedFiles={clearChangedFiles}
                        onToggleNodeKind={toggleNodeKindFilter}
                        onFilterPanelOpenChange={setFilterPanelOpen}
                        onFilterUpdate={updateFilters}
                        onFilterReset={resetFilters}
                        onOpenPathFinder={openMobilePathFinder}
                        onExportMenuOpenChange={setExportMenuOpen}
                        onLocaleChange={onLocaleChange}
                        onPresetChange={setPreset}
                        onAccentChange={setAccent}
                        onHeadingFontChange={setHeadingFont}
                        onOpenHelp={openMobileHelp}
                    />
                ),
            }}
            dock={codeViewerSelection && showCodeViewerDock ? (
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
            modal={codeViewerSelection && showCodeViewerModal ? (
                <div className={styles.codeViewerBackdrop} onMouseDown={closeCodeViewerModal}>
                    <div className={styles.codeViewerModal} onMouseDown={(event) => event.stopPropagation()}>
                        <CardsCodeViewer
                            projectId={projectId}
                            selection={codeViewerSelection}
                            locale={locale}
                            presentation="modal"
                            onClose={closeCodeViewerModal}
                        />
                    </div>
                </div>
            ) : null}
            overlay={(
                <>
                    {pathFinderOpen && (
                        <CardsPathFinderModal
                            source={pathFinderSource}
                            locale={locale}
                            selectedNodeId={pathFinderSelectedNodeId}
                            onClose={closePathFinder}
                            onReveal={handlePathFinderReveal}
                            onResult={setPathFinderResult}
                        />
                    )}
                    {showOnboarding && (
                        <CardsOnboardingOverlay
                            locale={locale}
                            stepIndex={onboardingStepIndex}
                            onStepChange={setOnboardingStep}
                            onDismiss={(remember) => {
                                if (remember) {
                                    dismissOnboarding()
                                    return
                                }
                                closeOnboarding()
                            }}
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
