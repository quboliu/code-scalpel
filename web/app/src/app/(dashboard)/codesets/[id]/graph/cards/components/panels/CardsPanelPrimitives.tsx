import type { ReactNode } from 'react'

import styles from '../../cards.module.css'

export function PanelTitle({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
    return (
        <div className={styles.panelTitle}>
            <div className={styles.eyebrow}>{eyebrow}</div>
            <h2 title={title}>{title}</h2>
            {subtitle && <p title={subtitle}>{subtitle}</p>}
        </div>
    )
}

export function SectionTitle({ children }: { children: ReactNode }) {
    return <div className={styles.sectionTitle}>{children}</div>
}

export function MetricGrid({ items }: { items: Array<[string, string | number]> }) {
    return (
        <div className={styles.metricGrid}>
            {items.map(([label, value]) => (
                <div key={label} className={styles.metric}>
                    <div>{value}</div>
                    <span>{label}</span>
                </div>
            ))}
        </div>
    )
}
