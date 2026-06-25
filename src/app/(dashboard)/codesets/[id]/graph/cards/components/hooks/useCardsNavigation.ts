import { useCallback, useMemo, useState } from 'react'
import type { NodeMouseHandler } from '@xyflow/react'

import type { CardsFlowNode, CardsGraphModel, CardsSelection } from '../../lib/cardsModel'
import {
    cardsNavigationContextsForNodeHistory,
    jumpCardsNavigationContextHistory,
    popCardsNavigationContextHistory,
    pushCardsNavigationContextHistory,
    type CardsNavigationContext,
} from '../../lib/cardsNavigationHistory'
import { EMPTY_FILE_IDS, type CardsGraphViewMode } from '../../lib/cardsViewTypes'

export function useCardsNavigation(
    model: CardsGraphModel,
    graphViewMode: CardsGraphViewMode = 'structural',
    onGraphViewModeChange?: (mode: CardsGraphViewMode) => void,
) {
    const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
    const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
    const [activePackageId, setActivePackageId] = useState<string | null>(null)
    const [contextHistory, setContextHistory] = useState<CardsNavigationContext[]>([])
    const [expandedFileIdsByPackage, setExpandedFileIdsByPackage] = useState<Map<string, Set<string>>>(() => new Map())

    const navigationContext = useMemo<CardsNavigationContext>(() => ({
        graphViewMode,
        activeLayerId,
        activePackageId,
        selectedNodeId,
    }), [activeLayerId, activePackageId, graphViewMode, selectedNodeId])
    const navigationHistory = useMemo(() => cardsNavigationContextsForNodeHistory(contextHistory, model), [contextHistory, model])
    const activeLayer = useMemo(() => activeLayerId ? model.layers.find((layer) => layer.id === activeLayerId) ?? null : null, [activeLayerId, model.layers])
    const activePackage = useMemo(() => activePackageId ? model.packages.find((pkg) => pkg.id === activePackageId) ?? null : null, [activePackageId, model.packages])
    const sliceKey = activePackageId ?? activeLayerId ?? 'overview'
    const expandedFileIds = useMemo(() => activePackageId ? expandedFileIdsByPackage.get(activePackageId) ?? EMPTY_FILE_IDS : EMPTY_FILE_IDS, [activePackageId, expandedFileIdsByPackage])
    const selectedSelection = selectedNodeId ? model.nodeToSelection.get(selectedNodeId) ?? null : null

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

    const expandFilesForPackage = useCallback((packageId: string, fileIds: string[]) => {
        if (fileIds.length === 0) return
        setExpandedFileIdsByPackage((current) => {
            const packageSet = new Set(current.get(packageId) ?? [])
            let changed = false
            for (const fileId of fileIds) {
                if (packageSet.has(fileId)) continue
                packageSet.add(fileId)
                changed = true
            }
            if (!changed) return current
            const next = new Map(current)
            next.set(packageId, packageSet)
            return next
        })
    }, [])

    const navigateToContext = useCallback((next: CardsNavigationContext, options: { recordNodeHistory?: boolean } = {}) => {
        const recordNodeHistory = options.recordNodeHistory ?? true
        if (recordNodeHistory) {
            setContextHistory((current) => pushCardsNavigationContextHistory(current, navigationContext, next))
        }
        setActiveLayerId(next.activeLayerId)
        setActivePackageId(next.activePackageId)
        setSelectedNodeId(next.selectedNodeId)
    }, [navigationContext])

    const clearSelection = useCallback(() => {
        navigateToContext({ graphViewMode, activeLayerId, activePackageId, selectedNodeId: null })
    }, [activeLayerId, activePackageId, graphViewMode, navigateToContext])

    const showProjectOverview = useCallback(() => {
        navigateToContext({ graphViewMode, activeLayerId: null, activePackageId: null, selectedNodeId: null })
    }, [graphViewMode, navigateToContext])

    const showLayerOverview = useCallback(() => {
        navigateToContext({ graphViewMode, activeLayerId, activePackageId: null, selectedNodeId: null })
    }, [activeLayerId, graphViewMode, navigateToContext])

    const focusProjectNode = useCallback((nodeId: string | null) => {
        navigateToContext({ graphViewMode, activeLayerId: null, activePackageId: null, selectedNodeId: nodeId })
    }, [graphViewMode, navigateToContext])

    const goBack = useCallback(() => {
        if (activePackageId) {
            navigateToContext({ graphViewMode, activeLayerId, activePackageId: null, selectedNodeId: null })
        } else if (activeLayerId) {
            navigateToContext({ graphViewMode, activeLayerId: null, activePackageId: null, selectedNodeId: null })
        }
    }, [activeLayerId, activePackageId, graphViewMode, navigateToContext])

    const goHistoryBack = useCallback(() => {
        const popped = popCardsNavigationContextHistory(contextHistory)
        if (!popped.context) return
        const context = popped.context
        setContextHistory(popped.history)
        onGraphViewModeChange?.(context.graphViewMode)
        setActiveLayerId(context.activeLayerId)
        setActivePackageId(context.activePackageId)
        setSelectedNodeId(context.selectedNodeId)
    }, [contextHistory, onGraphViewModeChange])

    const goHistoryIndex = useCallback((index: number) => {
        const jumped = jumpCardsNavigationContextHistory(contextHistory, index)
        if (!jumped.context) return
        const context = jumped.context
        setContextHistory(jumped.history)
        onGraphViewModeChange?.(context.graphViewMode)
        setActiveLayerId(context.activeLayerId)
        setActivePackageId(context.activePackageId)
        setSelectedNodeId(context.selectedNodeId)
    }, [contextHistory, onGraphViewModeChange])

    const syncGraphViewMode = useCallback((nextGraphViewMode: CardsGraphViewMode) => {
        if (nextGraphViewMode === graphViewMode) return
        setSelectedNodeId(null)
        if (nextGraphViewMode !== 'structural') {
            setActiveLayerId(null)
            setActivePackageId(null)
        }
    }, [graphViewMode])

    const revealSelection = useCallback((selection: CardsSelection, nodeId = selection.nodeId) => {
        if (selection.kind === 'layer') {
            navigateToContext({ graphViewMode, activeLayerId: null, activePackageId: null, selectedNodeId: nodeId })
        } else if (selection.kind === 'package') {
            const layer = model.layerByPackage.get(selection.id)
            navigateToContext({ graphViewMode, activeLayerId: layer?.id ?? null, activePackageId: null, selectedNodeId: nodeId })
        } else if (selection.kind === 'file') {
            const layer = selection.pkg ? model.layerByPackage.get(selection.pkg.id) : model.layerByPackage.get(selection.file.packageId)
            setFileExpanded(selection.file.packageId, selection.file.id, true)
            navigateToContext({ graphViewMode, activeLayerId: layer?.id ?? null, activePackageId: selection.file.packageId, selectedNodeId: nodeId })
        } else {
            const layer = selection.pkg ? model.layerByPackage.get(selection.pkg.id) : selection.file ? model.layerByPackage.get(selection.file.packageId) : null
            if (selection.file) setFileExpanded(selection.file.packageId, selection.file.id, true)
            navigateToContext({
                graphViewMode,
                activeLayerId: layer?.id ?? null,
                activePackageId: selection.file?.packageId ?? selection.pkg?.id ?? null,
                selectedNodeId: nodeId,
            })
        }
    }, [graphViewMode, model.layerByPackage, navigateToContext, setFileExpanded])

    const revealNode = useCallback((nodeId: string) => {
        const selection = model.nodeToSelection.get(nodeId)
        if (selection) revealSelection(selection, nodeId)
        else navigateToContext({ graphViewMode, activeLayerId, activePackageId, selectedNodeId: nodeId })
    }, [activeLayerId, activePackageId, graphViewMode, model.nodeToSelection, navigateToContext, revealSelection])

    const onNodeClick = useCallback<NodeMouseHandler<CardsFlowNode>>((_, node) => {
        const nodeData = node.data
        if (nodeData?.kind === 'container' && typeof nodeData.containerId === 'string') {
            nodeData.onToggleContainer?.(nodeData.containerId)
            return
        }
        if (nodeData?.kind === 'portal' && typeof nodeData.targetLayerId === 'string') {
            navigateToContext({ graphViewMode, activeLayerId: nodeData.targetLayerId, activePackageId: null, selectedNodeId: null }, { recordNodeHistory: false })
            return
        }
        const selection = model.nodeToSelection.get(node.id)
        if (!activeLayerId && !activePackageId && selection?.kind === 'layer') {
            navigateToContext({ graphViewMode, activeLayerId: selection.id, activePackageId: null, selectedNodeId: null })
            return
        }
        if (!activePackageId && selection?.kind === 'package') {
            const layer = model.layerByPackage.get(selection.id)
            navigateToContext({ graphViewMode, activeLayerId: layer?.id ?? activeLayerId, activePackageId: selection.id, selectedNodeId: null })
            return
        }
        if (activePackageId && selection?.kind === 'file') {
            setFileExpanded(selection.file.packageId, selection.file.id, !expandedFileIds.has(selection.file.id))
            navigateToContext({ graphViewMode, activeLayerId, activePackageId, selectedNodeId: node.id })
            return
        }
        if (activePackageId && selection?.kind === 'symbol' && selection.file) {
            setFileExpanded(selection.file.packageId, selection.file.id, true)
        }
        navigateToContext({ graphViewMode, activeLayerId, activePackageId, selectedNodeId: selectedNodeId === node.id ? null : node.id })
    }, [activeLayerId, activePackageId, expandedFileIds, graphViewMode, model.layerByPackage, model.nodeToSelection, navigateToContext, selectedNodeId, setFileExpanded])

    return {
        selectedNodeId,
        setSelectedNodeId,
        activeLayerId,
        activePackageId,
        activeLayer,
        activePackage,
        navigationContext,
        navigationHistory,
        canGoHistoryBack: contextHistory.length > 0,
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
    }
}
