import { useCallback, useEffect, useRef, useState } from 'react'
import { FilePlus2, GitCompare } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsLocale } from '../lib/locales'

export function CardsDiffToggle({
    locale,
    diffMode,
    changedCount,
    affectedCount,
    changedFiles,
    onToggle,
    onApplyChangedFiles,
    onClearChangedFiles,
}: {
    locale: CardsLocale
    diffMode: boolean
    changedCount: number
    affectedCount: number
    changedFiles: string[]
    onToggle: () => void
    onApplyChangedFiles: (value: string) => void
    onClearChangedFiles: () => void
}) {
    const [sourceOpen, setSourceOpen] = useState(false)
    const [draft, setDraft] = useState('')
    const rootRef = useRef<HTMLDivElement | null>(null)
    const hasDiff = changedCount > 0

    useEffect(() => {
        if (sourceOpen) setDraft(changedFiles.join('\n'))
    }, [changedFiles, sourceOpen])

    useEffect(() => {
        if (!sourceOpen) return
        const onMouseDown = (event: MouseEvent) => {
            if (!rootRef.current?.contains(event.target as globalThis.Node)) setSourceOpen(false)
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setSourceOpen(false)
        }
        document.addEventListener('mousedown', onMouseDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
            document.removeEventListener('mousedown', onMouseDown)
            document.removeEventListener('keydown', onKeyDown)
        }
    }, [sourceOpen])

    const applyDraft = useCallback(() => {
        onApplyChangedFiles(draft)
        setSourceOpen(false)
    }, [draft, onApplyChangedFiles])

    const clearDraft = useCallback(() => {
        setDraft('')
        onClearChangedFiles()
        setSourceOpen(false)
    }, [onClearChangedFiles])

    return (
        <div className={styles.diffToggle} ref={rootRef}>
            <button
                type="button"
                className={diffMode && hasDiff ? styles.diffButtonActive : styles.diffButton}
                onClick={onToggle}
                disabled={!hasDiff}
                title={hasDiff ? (diffMode ? locale.diffToggle.hideOverlay : locale.diffToggle.showOverlay) : locale.diffToggle.noData}
                data-testid="ua-cards-diff-toggle"
            >
                <GitCompare />
                <span>{locale.common.diff}</span>
                <em>{diffMode && hasDiff ? 'ON' : 'OFF'}</em>
            </button>
            <button
                type="button"
                className={sourceOpen ? styles.diffSourceButtonActive : styles.diffSourceButton}
                onClick={() => setSourceOpen((current) => !current)}
                title={locale.diffSource.open}
                aria-expanded={sourceOpen}
                data-testid="ua-cards-diff-source-button"
            >
                <FilePlus2 />
                <span>{locale.diffSource.source}</span>
                <em>{changedFiles.length}</em>
            </button>
            {diffMode && hasDiff && (
                <div className={styles.diffLegend} data-testid="ua-cards-diff-legend">
                    <span>
                        <i data-diff="changed" />
                        {locale.diffToggle.changed} ({changedCount})
                    </span>
                    <span>
                        <i data-diff="affected" />
                        {locale.diffToggle.affected} ({affectedCount})
                    </span>
                </div>
            )}
            {sourceOpen && (
                <div className={styles.diffSourcePanel} data-testid="ua-cards-diff-source-panel">
                    <div className={styles.diffSourceHeader}>
                        <strong>{locale.diffSource.title}</strong>
                        <span>{locale.diffSource.filesCount(changedFiles.length)}</span>
                    </div>
                    <p>{locale.diffSource.hint}</p>
                    <textarea
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        placeholder={locale.diffSource.placeholder}
                        spellCheck={false}
                        data-testid="ua-cards-diff-source-input"
                    />
                    <em className={styles.diffSourceExample}>{locale.diffSource.example}</em>
                    <div className={styles.diffSourceActions}>
                        <button type="button" onClick={clearDraft} data-testid="ua-cards-diff-source-clear">
                            {locale.diffSource.clear}
                        </button>
                        <button type="button" onClick={applyDraft} data-testid="ua-cards-diff-source-apply">
                            {locale.diffSource.apply}
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}
