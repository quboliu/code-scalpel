import { useCallback, useMemo, useState } from 'react'
import type { NodeMouseHandler } from '@xyflow/react'

import type { CardsFlowNode, CardsGraphModel, CardsSelection } from '../../lib/cardsModel'
import { EMPTY_FILE_IDS } from '../../lib/cardsViewTypes'

export function useCardsNavigation(model: CardsGraphModel) {
    const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
    const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
    const [activePackageId, setActivePackageId] = useState<string | null>(null)
    const [expandedFileIdsByPackage, setExpandedFileIdsByPackage] = useState<Map<string, Set<string>>>(() => new Map())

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

    const clearSelection = useCallback(() => setSelectedNodeId(null), [])

    const showProjectOverview = useCallback(() => {
        setActiveLayerId(null)
        setActivePackageId(null)
        setSelectedNodeId(null)
    }, [])

    const showLayerOverview = useCallback(() => {
        setActivePackageId(null)
    }, [])

    const focusProjectNode = useCallback((nodeId: string | null) => {
        setActiveLayerId(null)
        setActivePackageId(null)
        setSelectedNodeId(nodeId)
    }, [])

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
    }, [model.layerByPackage, setFileExpanded])

    const revealNode = useCallback((nodeId: string) => {
        const selection = model.nodeToSelection.get(nodeId)
        if (selection) revealSelection(selection, nodeId)
        else setSelectedNodeId(nodeId)
    }, [model.nodeToSelection, revealSelection])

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

    return {
        selectedNodeId,
        setSelectedNodeId,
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
    }
}
