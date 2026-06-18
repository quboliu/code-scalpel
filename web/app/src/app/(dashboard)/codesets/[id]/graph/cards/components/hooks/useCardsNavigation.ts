import { useCallback, useMemo, useState } from 'react'
import type { NodeMouseHandler } from '@xyflow/react'

import type { CardsFlowNode, CardsGraphModel, CardsSelection } from '../../lib/cardsModel'
import {
    jumpCardsNavigationHistory,
    popCardsNavigationHistory,
    pushCardsNavigationContext,
    type CardsNavigationContext,
} from '../../lib/cardsNavigationHistory'
import { EMPTY_FILE_IDS } from '../../lib/cardsViewTypes'

export function useCardsNavigation(model: CardsGraphModel) {
    const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
    const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
    const [activePackageId, setActivePackageId] = useState<string | null>(null)
    const [navigationHistory, setNavigationHistory] = useState<CardsNavigationContext[]>([])
    const [expandedFileIdsByPackage, setExpandedFileIdsByPackage] = useState<Map<string, Set<string>>>(() => new Map())

    const navigationContext = useMemo<CardsNavigationContext>(() => ({
        activeLayerId,
        activePackageId,
        selectedNodeId,
    }), [activeLayerId, activePackageId, selectedNodeId])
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

    const navigateToContext = useCallback((next: CardsNavigationContext, options: { recordHistory?: boolean } = {}) => {
        const recordHistory = options.recordHistory ?? true
        if (recordHistory) {
            setNavigationHistory((current) => pushCardsNavigationContext(current, navigationContext, next))
        }
        setActiveLayerId(next.activeLayerId)
        setActivePackageId(next.activePackageId)
        setSelectedNodeId(next.selectedNodeId)
    }, [navigationContext])

    const clearSelection = useCallback(() => {
        navigateToContext({ activeLayerId, activePackageId, selectedNodeId: null })
    }, [activeLayerId, activePackageId, navigateToContext])

    const showProjectOverview = useCallback(() => {
        navigateToContext({ activeLayerId: null, activePackageId: null, selectedNodeId: null })
    }, [navigateToContext])

    const showLayerOverview = useCallback(() => {
        navigateToContext({ activeLayerId, activePackageId: null, selectedNodeId: null })
    }, [activeLayerId, navigateToContext])

    const focusProjectNode = useCallback((nodeId: string | null) => {
        navigateToContext({ activeLayerId: null, activePackageId: null, selectedNodeId: nodeId })
    }, [navigateToContext])

    const goBack = useCallback(() => {
        if (activePackageId) {
            navigateToContext({ activeLayerId, activePackageId: null, selectedNodeId: null })
        } else if (activeLayerId) {
            navigateToContext({ activeLayerId: null, activePackageId: null, selectedNodeId: null })
        }
    }, [activeLayerId, activePackageId, navigateToContext])

    const goHistoryBack = useCallback(() => {
        const popped = popCardsNavigationHistory(navigationHistory)
        if (!popped.context) return
        setNavigationHistory(popped.history)
        setActiveLayerId(popped.context.activeLayerId)
        setActivePackageId(popped.context.activePackageId)
        setSelectedNodeId(popped.context.selectedNodeId)
    }, [navigationHistory])

    const goHistoryIndex = useCallback((index: number) => {
        const jumped = jumpCardsNavigationHistory(navigationHistory, index)
        if (!jumped.context) return
        setNavigationHistory(jumped.history)
        setActiveLayerId(jumped.context.activeLayerId)
        setActivePackageId(jumped.context.activePackageId)
        setSelectedNodeId(jumped.context.selectedNodeId)
    }, [navigationHistory])

    const revealSelection = useCallback((selection: CardsSelection, nodeId = selection.nodeId) => {
        if (selection.kind === 'layer') {
            navigateToContext({ activeLayerId: null, activePackageId: null, selectedNodeId: nodeId })
        } else if (selection.kind === 'package') {
            const layer = model.layerByPackage.get(selection.id)
            navigateToContext({ activeLayerId: layer?.id ?? null, activePackageId: null, selectedNodeId: nodeId })
        } else if (selection.kind === 'file') {
            const layer = selection.pkg ? model.layerByPackage.get(selection.pkg.id) : model.layerByPackage.get(selection.file.packageId)
            setFileExpanded(selection.file.packageId, selection.file.id, true)
            navigateToContext({ activeLayerId: layer?.id ?? null, activePackageId: selection.file.packageId, selectedNodeId: nodeId })
        } else {
            const layer = selection.pkg ? model.layerByPackage.get(selection.pkg.id) : selection.file ? model.layerByPackage.get(selection.file.packageId) : null
            if (selection.file) setFileExpanded(selection.file.packageId, selection.file.id, true)
            navigateToContext({
                activeLayerId: layer?.id ?? null,
                activePackageId: selection.file?.packageId ?? selection.pkg?.id ?? null,
                selectedNodeId: nodeId,
            })
        }
    }, [model.layerByPackage, navigateToContext, setFileExpanded])

    const revealNode = useCallback((nodeId: string) => {
        const selection = model.nodeToSelection.get(nodeId)
        if (selection) revealSelection(selection, nodeId)
        else navigateToContext({ activeLayerId, activePackageId, selectedNodeId: nodeId })
    }, [activeLayerId, activePackageId, model.nodeToSelection, navigateToContext, revealSelection])

    const onNodeClick = useCallback<NodeMouseHandler<CardsFlowNode>>((_, node) => {
        const selection = model.nodeToSelection.get(node.id)
        if (!activeLayerId && !activePackageId && selection?.kind === 'layer') {
            navigateToContext({ activeLayerId: selection.id, activePackageId: null, selectedNodeId: null })
            return
        }
        if (!activePackageId && selection?.kind === 'package') {
            const layer = model.layerByPackage.get(selection.id)
            navigateToContext({ activeLayerId: layer?.id ?? activeLayerId, activePackageId: selection.id, selectedNodeId: null })
            return
        }
        if (activePackageId && selection?.kind === 'file') {
            setFileExpanded(selection.file.packageId, selection.file.id, !expandedFileIds.has(selection.file.id))
            navigateToContext({ activeLayerId, activePackageId, selectedNodeId: node.id })
            return
        }
        if (activePackageId && selection?.kind === 'symbol' && selection.file) {
            setFileExpanded(selection.file.packageId, selection.file.id, true)
        }
        navigateToContext({ activeLayerId, activePackageId, selectedNodeId: selectedNodeId === node.id ? null : node.id })
    }, [activeLayerId, activePackageId, expandedFileIds, model.layerByPackage, model.nodeToSelection, navigateToContext, selectedNodeId, setFileExpanded])

    return {
        selectedNodeId,
        setSelectedNodeId,
        activeLayerId,
        activePackageId,
        activeLayer,
        activePackage,
        navigationContext,
        navigationHistory,
        canGoHistoryBack: navigationHistory.length > 0,
        sliceKey,
        expandedFileIds,
        selectedSelection,
        clearSelection,
        showProjectOverview,
        showLayerOverview,
        focusProjectNode,
        goBack,
        goHistoryBack,
        goHistoryIndex,
        revealSelection,
        revealNode,
        expandFilesForPackage,
        onNodeClick,
    }
}
