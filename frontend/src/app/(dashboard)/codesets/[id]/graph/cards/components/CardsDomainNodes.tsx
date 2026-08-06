'use client'

import { memo, useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'

import styles from '../cards.module.css'
import type { CardsDomainFlowNode } from '../lib/cardsDomainGraph'

function domainCardClass(baseClass: string, selected: boolean | undefined): string {
    return selected ? `${baseClass} ${styles.domainCardSelected}` : baseClass
}

function useDeferredDomainOpen(data: CardsDomainFlowNode['data']) {
    const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

    useEffect(() => () => {
        if (clickTimer.current) clearTimeout(clickTimer.current)
    }, [])

    return {
        click: () => {
            if (clickTimer.current) clearTimeout(clickTimer.current)
            clickTimer.current = setTimeout(() => {
                data.onSelect?.(data.sourceNodeId)
                clickTimer.current = null
            }, 180)
        },
        doubleClick: () => {
            if (clickTimer.current) {
                clearTimeout(clickTimer.current)
                clickTimer.current = null
            }
            data.onSelect?.(data.sourceNodeId)
            if (data.domainId) data.onOpenDomain?.(data.domainId, data.sourceNodeId)
        },
    }
}

function DomainClusterCard({ data }: NodeProps<CardsDomainFlowNode>) {
    const domainOpen = useDeferredDomainOpen(data)

    return (
        <div
            className={domainCardClass(styles.domainClusterCard, data.selected)}
            style={{ '--node-accent': data.accent } as CSSProperties}
            onClick={(event) => {
                event.stopPropagation()
                if (event.detail >= 2) {
                    domainOpen.doubleClick()
                    return
                }
                domainOpen.click()
            }}
            onDoubleClick={(event) => {
                event.stopPropagation()
                domainOpen.doubleClick()
            }}
        >
            <Handle type="target" position={Position.Left} className={styles.hiddenHandle} />
            <Handle type="source" position={Position.Right} className={styles.hiddenHandle} />
            <div className={styles.domainKind}>{data.kind}</div>
            <h3>{data.label}</h3>
            <p>{data.summary}</p>
            <div className={styles.domainMetric}>{data.metric}</div>
        </div>
    )
}

function DomainFlowCard({ data }: NodeProps<CardsDomainFlowNode>) {
    return (
        <div
            className={domainCardClass(styles.domainFlowCard, data.selected)}
            style={{ '--node-accent': data.accent } as CSSProperties}
            onClick={(event) => {
                event.stopPropagation()
                data.onSelect?.(data.sourceNodeId)
            }}
        >
            <Handle type="target" position={Position.Left} className={styles.hiddenHandle} />
            <Handle type="source" position={Position.Right} className={styles.hiddenHandle} />
            {data.entryPoint && <div className={styles.domainEntry}>{data.entryPoint}</div>}
            <h3>{data.label}</h3>
            <p>{data.summary}</p>
            <div className={styles.domainMetric}>{data.metric}</div>
        </div>
    )
}

function DomainStepCard({ data }: NodeProps<CardsDomainFlowNode>) {
    return (
        <div
            className={domainCardClass(styles.domainStepCard, data.selected)}
            style={{ '--node-accent': data.accent } as CSSProperties}
            onClick={(event) => {
                event.stopPropagation()
                data.onSelect?.(data.sourceNodeId)
            }}
        >
            <Handle type="target" position={Position.Left} className={styles.hiddenHandle} />
            <Handle type="source" position={Position.Right} className={styles.hiddenHandle} />
            <div className={styles.domainStepTitle}>
                <span>{data.order}</span>
                <strong>{data.label}</strong>
            </div>
            <p>{data.summary}</p>
            <div className={styles.domainMetric}>{data.metric}</div>
        </div>
    )
}

export const cardsDomainNodeTypes = {
    'domain-cluster-card': memo(DomainClusterCard),
    'domain-flow-card': memo(DomainFlowCard),
    'domain-step-card': memo(DomainStepCard),
}
