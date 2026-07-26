import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { NodeMouseHandler } from '@xyflow/react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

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

    // —— #10 Cards node 深链 v1（?view=cards&node=<nodeId>）——
    // 公开 next/navigation API：router.replace 双向同步；searchParams 为响应式
    // 真源，初始加载与浏览器前进/后退走同一条恢复路径。
    const router = useRouter()
    const searchParams = useSearchParams()
    const pathname = usePathname()
    const deepLinkNodeParam = searchParams?.get('node') ?? null
    // 双向同步的单一账本：我们认知中 URL 当前应呈现的 node 值。
    const deepLinkUrlNodeRef = useRef<string | null>(null)
    // 等待 router 传播的写入账本：state→URL 主动 replace 后，Next 把新 URL 反映到
    // useSearchParams 之前有异步窗口。记住预计 node 值（expected）与写入前 URL 的
    // node 值（previous）：窗口内再观察到 previous 属于 stale URL（保留 selection），
    // 观察到 expected 则消费等待；观察到其他值才是真实外部导航。
    const deepLinkPendingWriteRef = useRef<{ expected: string | null; previous: string | null } | null>(null)
    // URL 驱动的恢复刚发生的那个 commit 跳过 state→URL 回写，避免互相清空/死循环。
    const deepLinkSuppressWriteRef = useRef(false)

    // URL → state：以当前 URL 为准恢复。只接受 model.nodeToSelection 中已存在的
    // node；无效/未知 node 安全忽略——不伪造选中、不动 URL、不污染其他参数。
    useEffect(() => {
        if (!searchParams) return
        const pendingWrite = deepLinkPendingWriteRef.current
        if (pendingWrite) {
            if (deepLinkNodeParam === pendingWrite.expected) {
                // 我们的 replace 已传播回来：消费等待状态，无需任何恢复。
                deepLinkPendingWriteRef.current = null
                return
            }
            if (deepLinkNodeParam === pendingWrite.previous) {
                // stale URL：replace 尚未传播，保留刚刚的 selection，不清除也不重写。
                return
            }
            // 既非预计值也非写入前旧值：真实外部导航，放弃等待并按当前 URL 恢复。
            deepLinkPendingWriteRef.current = null
        }
        if (deepLinkNodeParam === deepLinkUrlNodeRef.current) return
        if (deepLinkNodeParam) {
            if (graphViewMode !== 'structural') return
            const selection = model.nodeToSelection.get(deepLinkNodeParam)
            if (!selection) return
            deepLinkUrlNodeRef.current = deepLinkNodeParam
            deepLinkSuppressWriteRef.current = true
            revealSelection(selection, deepLinkNodeParam)
            return
        }
        deepLinkUrlNodeRef.current = null
        deepLinkSuppressWriteRef.current = true
        if (selectedNodeId) clearSelection()
    }, [clearSelection, deepLinkNodeParam, graphViewMode, model.nodeToSelection, revealSelection, searchParams, selectedNodeId])

    // state → URL：结构 Cards 图中可验证（nodeToSelection 存在）的 selection 用
    // router.replace(..., { scroll: false }) 同步 node；从当前 searchParams 重建
    // query，原样保留 view=cards 与全部无关参数（diffFiles/changedFiles 等）；
    // 清除选中或选中不可验证时删除 node。knowledge/domain 的临时选中不编码。
    useEffect(() => {
        if (!searchParams) return
        if (deepLinkSuppressWriteRef.current) {
            deepLinkSuppressWriteRef.current = false
            return
        }
        const verifiableNodeId = graphViewMode === 'structural' && selectedNodeId && model.nodeToSelection.has(selectedNodeId)
            ? selectedNodeId
            : null
        if (verifiableNodeId === deepLinkUrlNodeRef.current) return
        // 先记账（预计值 + 写入前 URL 的旧值）再 replace：传播窗口内的 stale
        // 重渲染由 URL→state 据此识别，不会误判为浏览器回退。
        deepLinkPendingWriteRef.current = { expected: verifiableNodeId, previous: deepLinkNodeParam }
        deepLinkUrlNodeRef.current = verifiableNodeId
        const params = new URLSearchParams(searchParams.toString())
        if (verifiableNodeId) params.set('node', verifiableNodeId)
        else params.delete('node')
        const query = params.toString()
        const base = pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '')
        router.replace(query ? `${base}?${query}` : base, { scroll: false })
    }, [deepLinkNodeParam, graphViewMode, model.nodeToSelection, pathname, router, searchParams, selectedNodeId])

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
