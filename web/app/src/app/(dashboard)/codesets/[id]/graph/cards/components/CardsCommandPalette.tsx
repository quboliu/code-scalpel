import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsLocale } from '../lib/locales'

export interface CardsCommandPaletteAction {
    id: string
    group: string
    title: string
    description: string
    icon: ReactNode
    shortcut?: string
    active?: boolean
    keywords?: string[]
    run: () => void
}

export function CardsCommandPalette({
    locale,
    open,
    actions,
    onClose,
}: {
    locale: CardsLocale
    open: boolean
    actions: CardsCommandPaletteAction[]
    onClose: () => void
}) {
    const [query, setQuery] = useState('')
    const [activeIndex, setActiveIndex] = useState(0)
    const inputRef = useRef<HTMLInputElement | null>(null)

    const filteredActions = useMemo(() => {
        const q = query.trim().toLowerCase()
        if (!q) return actions
        return actions.filter((action) => {
            const haystack = [
                action.id,
                action.group,
                action.title,
                action.description,
                action.shortcut ?? '',
                ...(action.keywords ?? []),
            ].join(' ').toLowerCase()
            return haystack.includes(q)
        })
    }, [actions, query])

    useEffect(() => {
        if (!open) return
        setQuery('')
        setActiveIndex(0)
        window.requestAnimationFrame(() => inputRef.current?.focus())
    }, [open])

    useEffect(() => {
        setActiveIndex((current) => Math.min(current, Math.max(filteredActions.length - 1, 0)))
    }, [filteredActions.length])

    if (!open) return null

    const runAction = (action: CardsCommandPaletteAction) => {
        onClose()
        window.requestAnimationFrame(() => action.run())
    }

    return (
        <div className={styles.commandOverlay} data-testid="ua-cards-command-palette" onMouseDown={onClose}>
            <div className={styles.commandDialog} onMouseDown={(event) => event.stopPropagation()}>
                <div className={styles.commandHeader}>
                    <div className={styles.commandTitleBlock}>
                        <span className={styles.commandIcon}>
                            <Search />
                        </span>
                        <div>
                            <h2>{locale.commandPalette.title}</h2>
                            <p>{locale.commandPalette.subtitle}</p>
                        </div>
                    </div>
                    <button type="button" className={styles.helpClose} onClick={onClose} aria-label={locale.helpPanel.close}>
                        <X />
                    </button>
                </div>
                <div className={styles.commandSearchBox}>
                    <Search />
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'ArrowDown') {
                                event.preventDefault()
                                setActiveIndex((current) => filteredActions.length === 0 ? 0 : Math.min(current + 1, filteredActions.length - 1))
                            } else if (event.key === 'ArrowUp') {
                                event.preventDefault()
                                setActiveIndex((current) => filteredActions.length === 0 ? 0 : Math.max(current - 1, 0))
                            } else if (event.key === 'Enter') {
                                event.preventDefault()
                                const action = filteredActions[activeIndex]
                                if (action) runAction(action)
                            } else if (event.key === 'Escape') {
                                event.preventDefault()
                                onClose()
                            }
                        }}
                        placeholder={locale.commandPalette.placeholder}
                        data-testid="ua-cards-command-input"
                    />
                </div>
                <div className={styles.commandList}>
                    {filteredActions.length === 0 ? (
                        <div className={styles.commandEmpty}>{locale.commandPalette.noResults}</div>
                    ) : (
                        filteredActions.map((action, index) => (
                            <button
                                key={action.id}
                                type="button"
                                className={index === activeIndex ? styles.commandItemActive : styles.commandItem}
                                onMouseEnter={() => setActiveIndex(index)}
                                onClick={() => runAction(action)}
                                data-testid={`ua-cards-command-${action.id}`}
                            >
                                <span className={styles.commandItemIcon}>{action.icon}</span>
                                <span className={styles.commandItemText}>
                                    <strong>
                                        {action.title}
                                        {action.active ? <em>{locale.commandPalette.active}</em> : null}
                                    </strong>
                                    <span>{action.description}</span>
                                </span>
                                <span className={styles.commandItemMeta}>
                                    <small>{action.group}</small>
                                    {action.shortcut ? <kbd>{action.shortcut}</kbd> : null}
                                </span>
                            </button>
                        ))
                    )}
                </div>
            </div>
        </div>
    )
}
