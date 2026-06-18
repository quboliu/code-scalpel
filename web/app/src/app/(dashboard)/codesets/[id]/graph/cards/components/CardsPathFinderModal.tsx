import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Node } from '@xyflow/react'
import { Route, X } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsFlowEdge, CardsNodeData } from '../lib/cardsModel'
import type { CardsLocale } from '../lib/locales'
import type { PathFinderResult } from '../lib/cardsViewTypes'
import { findShortestVisiblePath, nodeOptionLabel } from '../lib/cardsVisibleGraph'

export function CardsPathFinderModal({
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
    locale: CardsLocale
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
