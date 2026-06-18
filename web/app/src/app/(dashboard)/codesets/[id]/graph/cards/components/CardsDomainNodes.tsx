'use client'

import { memo } from 'react'
import type { CSSProperties } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'

import styles from '../cards.module.css'
import type { CardsDomainFlowNode } from '../lib/cardsDomainGraph'

function DomainClusterCard({ data }: NodeProps<CardsDomainFlowNode>) {
    return (
        <div className={styles.domainClusterCard} style={{ '--node-accent': data.accent } as CSSProperties}>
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
        <div className={styles.domainFlowCard} style={{ '--node-accent': data.accent } as CSSProperties}>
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
        <div className={styles.domainStepCard} style={{ '--node-accent': data.accent } as CSSProperties}>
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
