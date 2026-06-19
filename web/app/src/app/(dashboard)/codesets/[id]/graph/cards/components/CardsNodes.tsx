'use client'

import { memo } from 'react'
import type { CSSProperties } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'

import styles from '../cards.module.css'
import type { CardsFlowNode, CardsNodeData } from '../lib/cardsModel'

function PackageCard({ data }: NodeProps<CardsFlowNode>) {
    return (
        <div
            className={[
                styles.packageCard,
                data.isSelected ? styles.nodeSelected : '',
                data.isNeighbor ? styles.nodeNeighbor : '',
                data.isDimmed ? styles.nodeDimmed : '',
                data.isSearchHit ? styles.nodeSearchHit : '',
                data.isPathHit ? styles.nodePathHit : '',
                data.isTourHit ? styles.nodeTourHit : '',
                data.isDiffChanged ? styles.nodeDiffChanged : '',
                data.isDiffAffected ? styles.nodeDiffAffected : '',
            ].filter(Boolean).join(' ')}
            style={{ '--node-accent': data.accent } as CSSProperties}
        >
            <Handle type="target" position={Position.Top} className={styles.hiddenHandle} />
            <div className={styles.packageStripe} />
            <div className={styles.packageHeader}>
                <div className={styles.eyebrow}>{data.eyebrow || 'Package'}</div>
                <div className={styles.packageTitle} title={data.subtitle}>{data.label}</div>
                <div className={styles.packagePath} title={data.subtitle}>{data.subtitle}</div>
                <div className={styles.packageMeta}>
                    <span>{data.detail}</span>
                    <span>{data.metric}</span>
                    {data.mutedMetric && <span>{data.mutedMetric}</span>}
                </div>
            </div>
            <Handle type="source" position={Position.Bottom} className={styles.hiddenHandle} />
        </div>
    )
}

function FileCard({ data }: NodeProps<CardsFlowNode>) {
    return <EntityCard data={data} eyebrow={data.eyebrow || 'File'} />
}

function SymbolCard({ data }: NodeProps<CardsFlowNode>) {
    return <EntityCard data={data} eyebrow={data.eyebrow || data.subtitle || 'Symbol'} compact />
}

function PortalCard({ data }: NodeProps<CardsFlowNode>) {
    return (
        <div
            className={[
                styles.portalCard,
                data.isSelected ? styles.nodeSelected : '',
                data.isNeighbor ? styles.nodeNeighbor : '',
                data.isDimmed ? styles.nodeDimmed : '',
                data.isSearchHit ? styles.nodeSearchHit : '',
                data.isPathHit ? styles.nodePathHit : '',
                data.isTourHit ? styles.nodeTourHit : '',
                data.isDiffChanged ? styles.nodeDiffChanged : '',
                data.isDiffAffected ? styles.nodeDiffAffected : '',
            ].filter(Boolean).join(' ')}
            style={{ '--node-accent': data.accent } as CSSProperties}
        >
            <Handle type="target" position={Position.Top} className={styles.hiddenHandle} />
            <div className={styles.portalBody}>
                <div className={styles.portalTitleRow}>
                    <span className={styles.portalDot} />
                    <strong title={data.targetLayerName || data.label}>{data.targetLayerName || data.label}</strong>
                    <span aria-hidden="true">-&gt;</span>
                </div>
                <div className={styles.portalMeta}>
                    <span>{data.metric}</span>
                    <em>{data.mutedMetric || 'portal'}</em>
                </div>
            </div>
            <Handle type="source" position={Position.Bottom} className={styles.hiddenHandle} />
        </div>
    )
}

function EntityCard({ data, eyebrow, compact }: { data: CardsNodeData; eyebrow: string; compact?: boolean }) {
    return (
        <div
            className={[
                styles.entityCard,
                compact ? styles.symbolCard : styles.fileCard,
                data.isExpanded ? styles.nodeExpanded : '',
                data.isSelected ? styles.nodeSelected : '',
                data.isNeighbor ? styles.nodeNeighbor : '',
                data.isDimmed ? styles.nodeDimmed : '',
                data.isSearchHit ? styles.nodeSearchHit : '',
                data.isPathHit ? styles.nodePathHit : '',
                data.isTourHit ? styles.nodeTourHit : '',
                data.isDiffChanged ? styles.nodeDiffChanged : '',
                data.isDiffAffected ? styles.nodeDiffAffected : '',
            ].filter(Boolean).join(' ')}
            style={{ '--node-accent': data.accent } as CSSProperties}
        >
            <Handle type="target" position={Position.Top} className={styles.hiddenHandle} />
            <div className={styles.cardStripe} />
            <div className={styles.cardHeader}>
                <span className={styles.eyebrow}>{eyebrow}</span>
                <span className={styles.cardMetric}>{data.metric}</span>
            </div>
            <div className={styles.cardTitle} title={data.label}>{data.label}</div>
            <div className={styles.cardSubtitle} title={data.detail}>{data.detail}</div>
            {data.mutedMetric && <div className={styles.cardFooter}>{data.mutedMetric}</div>}
            <Handle type="source" position={Position.Bottom} className={styles.hiddenHandle} />
        </div>
    )
}

export const cardsNodeTypes = {
    'package-card': memo(PackageCard),
    'file-card': memo(FileCard),
    'symbol-card': memo(SymbolCard),
    'portal-card': memo(PortalCard),
}
