import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, Clipboard, Search, X } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsLocale } from '../lib/locales'
import type { CardsSearchResult, SearchMode } from '../lib/cardsViewTypes'

export function CardsSearchBar({
    locale,
    query,
    setQuery,
    open,
    setOpen,
    mode,
    setMode,
    results,
    onReveal,
    onCopyContext,
}: {
    locale: CardsLocale
    query: string
    setQuery: (query: string) => void
    open: boolean
    setOpen: (open: boolean) => void
    mode: SearchMode
    setMode: (mode: SearchMode) => void
    results: CardsSearchResult[]
    onReveal: (result: CardsSearchResult) => void
    onCopyContext?: () => Promise<void>
}) {
    const listboxId = useId()
    const containerRef = useRef<HTMLDivElement>(null)
    const [activeIndex, setActiveIndex] = useState(-1)
    const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
    const showDropdown = open && query.trim().length > 0 && results.length > 0
    const boundedActiveIndex = results.length > 0 ? Math.min(Math.max(activeIndex, 0), results.length - 1) : -1

    useEffect(() => {
        const onMouseDown = (event: MouseEvent) => {
            const container = containerRef.current
            const target = event.target
            if (!container || !(target instanceof Node)) return
            if (container.contains(target)) return
            setOpen(false)
        }
        document.addEventListener('mousedown', onMouseDown, true)
        return () => document.removeEventListener('mousedown', onMouseDown, true)
    }, [setOpen])

    useEffect(() => {
        setActiveIndex((current) => {
            if (results.length === 0) return -1
            if (current < 0) return 0
            return Math.min(current, results.length - 1)
        })
    }, [mode, query, results.length])

    useEffect(() => {
        setCopyState('idle')
    }, [mode, query])

    const revealResult = (result: CardsSearchResult) => {
        setOpen(false)
        onReveal(result)
    }

    const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'ArrowDown') {
            if (results.length === 0) return
            event.preventDefault()
            event.stopPropagation()
            setOpen(true)
            setActiveIndex((current) => current < 0 ? 0 : (current + 1) % results.length)
            return
        }

        if (event.key === 'ArrowUp') {
            if (results.length === 0) return
            event.preventDefault()
            event.stopPropagation()
            setOpen(true)
            setActiveIndex((current) => current < 0 ? results.length - 1 : (current - 1 + results.length) % results.length)
            return
        }

        if (event.key === 'Enter' && showDropdown && boundedActiveIndex >= 0) {
            event.preventDefault()
            event.stopPropagation()
            revealResult(results[boundedActiveIndex])
            return
        }

        if (event.key === 'Escape' && open) {
            event.preventDefault()
            event.stopPropagation()
            setOpen(false)
        }
    }

    const copyContext = async () => {
        if (!onCopyContext) return
        try {
            await onCopyContext()
            setCopyState('copied')
        } catch {
            setCopyState('failed')
        }
    }

    const optionId = (index: number) => `${listboxId}-option-${index}`
    const copyLabel = copyState === 'copied'
        ? locale.chatContext.copied
        : copyState === 'failed'
            ? locale.chatContext.copyFailed
            : locale.chatContext.copyPrompt

    return (
        <div className={styles.searchRow} ref={containerRef}>
            <div className={styles.searchRowInner}>
                <Search className={styles.searchIcon} />
                <input
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value)
                        setOpen(true)
                    }}
                    onFocus={() => setOpen(true)}
                    onKeyDown={onInputKeyDown}
                    placeholder={locale.common.searchPlaceholder}
                    data-testid="ua-cards-search-input"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={showDropdown}
                    aria-controls={listboxId}
                    aria-activedescendant={showDropdown && boundedActiveIndex >= 0 ? optionId(boundedActiveIndex) : undefined}
                />
                <div className={styles.searchModeToggle}>
                    <button type="button" className={mode === 'fuzzy' ? styles.searchModeActive : ''} onClick={() => setMode('fuzzy')}>
                        {locale.common.fuzzy}
                    </button>
                    <button type="button" className={mode === 'semantic' ? styles.searchModeActive : ''} onClick={() => setMode('semantic')}>
                        {locale.common.semantic}
                    </button>
                </div>
                {query.trim() && (
                    <span className={styles.searchCount}>
                        {results.length} {results.length === 1 ? locale.common.result : locale.common.results} ({mode === 'fuzzy' ? locale.common.fuzzy : locale.common.semantic})
                    </span>
                )}
                {query.trim() && onCopyContext && (
                    <button
                        type="button"
                        onClick={copyContext}
                        className={copyState === 'copied' ? styles.iconButtonActive : styles.iconButton}
                        aria-label={copyLabel}
                        title={copyLabel}
                        data-testid="ua-cards-copy-chat-context"
                    >
                        {copyState === 'copied' ? <Check /> : <Clipboard />}
                    </button>
                )}
                {query && (
                    <button type="button" onClick={() => {
                        setQuery('')
                        setOpen(false)
                    }} className={styles.iconButton} aria-label="Clear search">
                        <X />
                    </button>
                )}
            </div>
            {showDropdown && (
                <div className={styles.searchDropdown} id={listboxId} role="listbox">
                    {results.map((result, index) => (
                        <button
                            key={`${result.nodeId}:${index}`}
                            id={optionId(index)}
                            type="button"
                            role="option"
                            aria-selected={index === boundedActiveIndex}
                            className={index === boundedActiveIndex ? styles.searchResultActive : undefined}
                            onMouseDown={(event) => event.preventDefault()}
                            onMouseEnter={() => setActiveIndex(index)}
                            onClick={() => revealResult(result)}
                        >
                            <span className={styles.resultBadge}>{result.type}</span>
                            <span className={styles.resultMain}>{result.label}</span>
                            <span className={styles.resultDetail}>{result.detail}</span>
                            <span className={styles.relevanceBar}>
                                <span style={{ width: `${result.relevance}%` }} />
                            </span>
                            <span className={styles.resultScore}>{result.relevance}%</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}
