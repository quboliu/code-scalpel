import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Clipboard, ListCollapse, ListTree, Maximize2, RefreshCcw, X } from 'lucide-react'
import { Highlight, themes } from 'prism-react-renderer'

import styles from '../cards.module.css'
import { api } from '@/lib/api'
import { buildCodeViewerSegments, visibleCodeViewerText, type CodeViewerDisplayMode } from '../lib/cardsCodeViewer'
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
    const [displayMode, setDisplayMode] = useState<CodeViewerDisplayMode>('full')
    const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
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
    const language = prismLanguage(query.data?.extension ? query.data.extension.replace(/^\./, '') : fallbackLanguage(sourcePath))
    const lineInfo = highlightedRange
        ? `${locale.codeViewer.lines} ${highlightedRange.start}-${highlightedRange.end}`
        : locale.codeViewer.fullFile
    const isModal = presentation === 'modal'
    const canFocusRange = !!highlightedRange && !!query.data && !query.data.is_binary
    const effectiveDisplayMode: CodeViewerDisplayMode = canFocusRange ? displayMode : 'full'
    const segments = useMemo(
        () => buildCodeViewerSegments(content, highlightedRange, effectiveDisplayMode),
        [content, effectiveDisplayMode, highlightedRange],
    )
    const visibleText = useMemo(() => visibleCodeViewerText(segments), [segments])

    const copyVisibleSource = useCallback(async () => {
        try {
            await copyTextToClipboard(visibleText)
            setCopyState('copied')
            window.setTimeout(() => setCopyState('idle'), 1600)
        } catch {
            setCopyState('failed')
            window.setTimeout(() => setCopyState('idle'), 2200)
        }
    }, [visibleText])

    useEffect(() => {
        setDisplayMode('full')
        setCopyState('idle')
    }, [sourcePath, selection.kind, title])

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
        <div className={styles.codeViewer} data-testid="ua-cards-code-viewer">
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
                    {query.data && !query.data.is_binary && (
                        <button
                            type="button"
                            onClick={copyVisibleSource}
                            title={copyState === 'copied' ? locale.codeViewer.copied : copyState === 'failed' ? locale.codeViewer.copyFailed : locale.codeViewer.copySource}
                            aria-label={copyState === 'copied' ? locale.codeViewer.copied : copyState === 'failed' ? locale.codeViewer.copyFailed : locale.codeViewer.copySource}
                            data-testid="ua-cards-code-copy"
                        >
                            {copyState === 'copied' ? <Check /> : <Clipboard />}
                        </button>
                    )}
                    {canFocusRange && (
                        <button
                            type="button"
                            onClick={() => setDisplayMode((current) => current === 'focused' ? 'full' : 'focused')}
                            title={effectiveDisplayMode === 'focused' ? locale.codeViewer.showFullFile : locale.codeViewer.focusRange}
                            aria-label={effectiveDisplayMode === 'focused' ? locale.codeViewer.showFullFile : locale.codeViewer.focusRange}
                            aria-pressed={effectiveDisplayMode === 'focused'}
                            data-testid="ua-cards-code-focus-toggle"
                        >
                            {effectiveDisplayMode === 'focused' ? <ListTree /> : <ListCollapse />}
                        </button>
                    )}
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
                        <div className={styles.codeViewerStateCard}>
                            <strong>{locale.codeViewer.sourceUnavailable}</strong>
                            <span>{query.error instanceof Error ? query.error.message : String(query.error)}</span>
                            <button type="button" onClick={() => query.refetch()} data-testid="ua-cards-code-retry">
                                <RefreshCcw />
                                {locale.codeViewer.retry}
                            </button>
                        </div>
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
                        <Highlight code={content} language={language} theme={themes.vsDark}>
                            {({ className, style, tokens, getTokenProps }) => (
                                <pre
                                    className={`${className} ${styles.codeViewerPre}`}
                                    style={{ ...style, background: 'transparent' }}
                                    data-testid="ua-cards-code-highlighted-source"
                                >
                                    {segments.map((segment, index) => {
                                        if (segment.kind === 'fold') {
                                            return (
                                                <div key={`fold-${index}`} className={styles.codeFoldMarker} data-testid="ua-cards-code-fold">
                                                    {locale.codeViewer.foldedLines.replace('{count}', String(segment.omittedCount))}
                                                </div>
                                            )
                                        }
                                        const tokenLine = tokens[segment.lineNumber - 1] ?? []
                                        return (
                                            <div key={segment.lineNumber} className={segment.highlighted ? styles.codeLineHighlighted : styles.codeLine} data-highlighted-line={segment.highlighted ? 'true' : undefined}>
                                                <span className={styles.codeLineNumber}>{segment.lineNumber}</span>
                                                <code className={styles.codeLineContent}>
                                                    {tokenLine.length > 0
                                                        ? tokenLine.map((token, key) => (
                                                            <span key={key} {...getTokenProps({ token })} />
                                                        ))
                                                        : ' '}
                                                </code>
                                            </div>
                                        )
                                    })}
                                </pre>
                            )}
                        </Highlight>
                    </>
                ) : (
                    <div className={styles.codeViewerState}>{locale.codeViewer.noFile}</div>
                )}
            </div>
        </div>
    )
}

async function copyTextToClipboard(text: string): Promise<void> {
    if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        return
    }

    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', 'true')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    try {
        const copied = document.execCommand('copy')
        if (!copied) throw new Error('copy failed')
    } finally {
        document.body.removeChild(textarea)
    }
}

function prismLanguage(language: string): string {
    const normalized = language.replace(/^\./, '').toLowerCase()
    const byExtension: Record<string, string> = {
        cjs: 'javascript',
        h: 'c',
        hpp: 'cpp',
        js: 'javascript',
        jsx: 'jsx',
        md: 'markdown',
        mjs: 'javascript',
        proto: 'protobuf',
        py: 'python',
        rb: 'ruby',
        rs: 'rust',
        sh: 'bash',
        ts: 'typescript',
        tsx: 'tsx',
        yaml: 'yaml',
        yml: 'yaml',
    }
    return byExtension[normalized] ?? (normalized || 'text')
}
