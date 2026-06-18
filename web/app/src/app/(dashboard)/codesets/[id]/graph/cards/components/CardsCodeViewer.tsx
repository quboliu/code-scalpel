import { useEffect, useMemo, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Maximize2, X } from 'lucide-react'

import styles from '../cards.module.css'
import { api } from '@/lib/api'
import type { CardsLocale } from '../lib/locales'
import type { CodeViewerSelection } from '../lib/cardsViewTypes'
import { fallbackLanguage, formatBytes, normalizeSourcePath } from '../lib/cardsViewUtils'

export function CardsCodeViewer({
    projectId,
    selection,
    locale,
    presentation = 'dock',
    onClose,
    onExpand,
}: {
    projectId: string
    selection: CodeViewerSelection
    locale: CardsLocale
    presentation?: 'dock' | 'modal'
    onClose: () => void
    onExpand?: () => void
}) {
    const filePath = selection.kind === 'file' ? selection.file.id : selection.symbol.fileId
    const sourcePath = normalizeSourcePath(filePath)
    const title = selection.kind === 'file' ? selection.file.name : selection.symbol.name
    const highlightedRange = useMemo(() => {
        if (selection.kind !== 'symbol' || !selection.symbol.startLine) return null
        return {
            start: selection.symbol.startLine,
            end: selection.symbol.endLine ?? selection.symbol.startLine,
        }
    }, [selection])
    const query = useQuery({
        queryKey: ['ua-cards-code-viewer', projectId, sourcePath],
        queryFn: () => api.files.content(projectId, sourcePath),
        staleTime: 5 * 60 * 1000,
    })
    const bodyRef = useRef<HTMLDivElement | null>(null)
    const content = query.data?.content ?? ''
    const lines = useMemo(() => content.split('\n'), [content])
    const language = query.data?.extension ? query.data.extension.replace(/^\./, '') : fallbackLanguage(sourcePath)
    const lineInfo = highlightedRange
        ? `${locale.codeViewer.lines} ${highlightedRange.start}-${highlightedRange.end}`
        : locale.codeViewer.fullFile
    const isModal = presentation === 'modal'

    useEffect(() => {
        if (!query.data || !highlightedRange) return
        const frame = requestAnimationFrame(() => {
            bodyRef.current
                ?.querySelector('[data-highlighted-line="true"]')
                ?.scrollIntoView({ block: 'center' })
        })
        return () => cancelAnimationFrame(frame)
    }, [highlightedRange, query.data])

    return (
        <div className={styles.codeViewer}>
            <div className={styles.codeViewerHeader}>
                <div className={styles.codeViewerTitleBlock}>
                    <div className={styles.codeViewerMeta}>
                        <span>{language || 'text'}</span>
                        <span>{lineInfo}</span>
                    </div>
                    <div className={styles.codeViewerTitle} title={title}>{title}</div>
                    <div className={styles.codeViewerPath} title={sourcePath}>{sourcePath}</div>
                </div>
                <div className={styles.codeViewerActions}>
                    {onExpand && !isModal && (
                        <button type="button" onClick={onExpand} title={locale.codeViewer.openLarger} aria-label={locale.codeViewer.openLarger}>
                            <Maximize2 />
                        </button>
                    )}
                    <button type="button" onClick={onClose} title={isModal ? locale.codeViewer.closeExpanded : locale.codeViewer.closeViewer} aria-label={isModal ? locale.codeViewer.closeExpanded : locale.codeViewer.closeViewer}>
                        <X />
                    </button>
                </div>
            </div>
            <div className={styles.codeViewerBody} ref={bodyRef}>
                {query.isLoading ? (
                    <div className={styles.codeViewerState}>{locale.codeViewer.loading}</div>
                ) : query.isError ? (
                    <div className={styles.codeViewerState}>
                        <strong>{locale.codeViewer.sourceUnavailable}</strong>
                        <span>{query.error instanceof Error ? query.error.message : String(query.error)}</span>
                    </div>
                ) : query.data?.is_binary ? (
                    <div className={styles.codeViewerState}>
                        <strong>{locale.codeViewer.binaryTitle}</strong>
                        <span>{locale.codeViewer.binaryHint}</span>
                    </div>
                ) : query.data ? (
                    <>
                        <div className={styles.codeViewerFileMeta}>
                            <span>{query.data.line_count} {locale.codeViewer.linesLabel}</span>
                            <span>{formatBytes(query.data.size)}</span>
                            {query.data.truncated && <strong>{locale.codeViewer.truncated}</strong>}
                        </div>
                        <pre className={styles.codeViewerPre}>
                            {lines.map((line, index) => {
                                const lineNumber = index + 1
                                const highlighted = highlightedRange
                                    ? lineNumber >= highlightedRange.start && lineNumber <= highlightedRange.end
                                    : false
                                return (
                                    <div key={lineNumber} className={highlighted ? styles.codeLineHighlighted : styles.codeLine} data-highlighted-line={highlighted ? 'true' : undefined}>
                                        <span className={styles.codeLineNumber}>{lineNumber}</span>
                                        <code>{line || ' '}</code>
                                    </div>
                                )
                            })}
                        </pre>
                    </>
                ) : (
                    <div className={styles.codeViewerState}>{locale.codeViewer.noFile}</div>
                )}
            </div>
        </div>
    )
}
