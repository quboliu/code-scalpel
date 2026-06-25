'use client'

import { ArrowDownLeft, ArrowUpRight, Link2, Zap } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsFlowNode, CardsNodeData } from '../lib/cardsModel'
import type { CardsLocale } from '../lib/locales'

export type CardsNodeTooltipState = {
    node: CardsFlowNode
    x: number
    y: number
    incomingCount: number
    outgoingCount: number
    tags: string[]
}

export function CardsNodeTooltip({ tooltip, locale }: { tooltip: CardsNodeTooltipState | null; locale: CardsLocale }) {
    if (!tooltip) return null

    const data = tooltip.node.data as CardsNodeData
    const position = tooltipPosition(tooltip.x, tooltip.y)
    const totalConnections = tooltip.incomingCount + tooltip.outgoingCount

    return (
        <div
            className={styles.nodeTooltip}
            style={{ left: position.left, top: position.top }}
            data-testid="ua-cards-node-tooltip"
        >
            <div className={styles.nodeTooltipHeader}>
                <span>{nodeEyebrow(data, locale)}</span>
                <em>{data.metric}</em>
            </div>
            <h4>{data.label}</h4>
            <p>{data.detail || data.subtitle}</p>
            <div className={styles.nodeTooltipStats}>
                <span>
                    <ArrowDownLeft />
                    {tooltip.incomingCount} {locale.nodeTooltip.incoming}
                </span>
                <span>
                    <ArrowUpRight />
                    {tooltip.outgoingCount} {locale.nodeTooltip.outgoing}
                </span>
                <span>
                    <Zap />
                    {totalConnections} {locale.nodeTooltip.total}
                </span>
            </div>
            {data.mutedMetric && <div className={styles.nodeTooltipMuted}>{data.mutedMetric}</div>}
            {tooltip.tags.length > 0 && (
                <div className={styles.nodeTooltipTags} aria-label={locale.nodeTooltip.visibleRelations}>
                    {tooltip.tags.slice(0, 4).map((tag) => (
                        <span key={tag}>
                            <Link2 />
                            {tag}
                        </span>
                    ))}
                    {tooltip.tags.length > 4 && <em>+{tooltip.tags.length - 4}</em>}
                </div>
            )}
        </div>
    )
}

function nodeEyebrow(data: CardsNodeData, locale: CardsLocale): string {
    if (data.eyebrow === 'Layer') return locale.nodeKinds.layer
    if (data.eyebrow) return data.eyebrow
    return locale.nodeKinds[data.kind]
}

function tooltipPosition(x: number, y: number): { left: number; top: number } {
    if (typeof window === 'undefined') return { left: x + 16, top: y + 16 }
    const width = 320
    const height = 270
    return {
        left: Math.max(12, Math.min(x + 16, window.innerWidth - width - 12)),
        top: Math.max(12, Math.min(y + 16, window.innerHeight - height - 12)),
    }
}
