import { useCallback, useEffect, useMemo, useState } from 'react'
import { Route, X } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsLocale } from '../lib/locales'
import type { PathFinderResult, PathFinderRevealRequest } from '../lib/cardsViewTypes'
import type { CardsPathSource } from '../lib/cardsPathFinder'
import { findShortestVisiblePath, pathNodeOptionLabel } from '../lib/cardsPathFinder'

export function CardsPathFinderModal({
    source,
    locale,
    selectedNodeId,
    onClose,
    onReveal,
    onResult,
}: {
    source: CardsPathSource
    locale: CardsLocale
    selectedNodeId: string | null
    onClose: () => void
    onReveal: (request: PathFinderRevealRequest) => void
    onResult: (result: PathFinderResult | null) => void
}) {
    const selectableNodes = useMemo(() => source.nodes, [source.nodes])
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
    }, [onResult, selectableNodes, selectedNodeId, source.mode])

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
        const result = findShortestVisiblePath(source.edges, fromNodeId, toNodeId, source.mode)
        setPath(result)
        setStatus(result ? 'found' : 'none')
        onResult(result)
        setSearching(false)
    }, [fromNodeId, onResult, source.edges, source.mode, toNodeId])

    const handleReveal = useCallback((nodeId: string) => {
        onReveal({ source: path?.source ?? source.mode, nodeId })
        onClose()
    }, [onClose, onReveal, path?.source, source.mode])

    const disabledReason = source.disabledReason
        ?? (selectableNodes.length < 2 ? locale.pathFinder.notEnoughNodes : '')
    const canFind = !disabledReason && !!fromNodeId && !!toNodeId && fromNodeId !== toNodeId && !searching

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
                    <div className={styles.pathFinderSource} data-testid="ua-cards-path-source">
                        <span>{locale.pathFinder.currentSource}</span>
                        <strong>{source.label}</strong>
                    </div>
                    {disabledReason && (
                        <div className={styles.pathFinderEmpty} data-testid="ua-cards-path-disabled">
                            {disabledReason}
                        </div>
                    )}
                    <label className={styles.pathFinderField}>
                        <span>{locale.pathFinder.fromNode}</span>
                        <select value={fromNodeId} onChange={(event) => chooseFrom(event.target.value)} disabled={!!disabledReason} data-testid="ua-cards-path-from">
                            <option value="">{locale.pathFinder.selectNode}</option>
                            {selectableNodes.map((node) => (
                                <option key={node.id} value={node.id}>
                                    {pathNodeOptionLabel(node)}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className={styles.pathFinderField}>
                        <span>{locale.pathFinder.toNode}</span>
                        <select value={toNodeId} onChange={(event) => chooseTo(event.target.value)} disabled={!!disabledReason} data-testid="ua-cards-path-to">
                            <option value="">{locale.pathFinder.selectNode}</option>
                            {selectableNodes.map((node) => (
                                <option key={node.id} value={node.id}>
                                    {pathNodeOptionLabel(node)}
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
                                                <strong>{node.label}</strong>
                                                <em>{node.kindLabel}{node.detail ? ` · ${node.detail}` : ''}</em>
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
