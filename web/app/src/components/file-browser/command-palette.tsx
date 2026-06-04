'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FileIcon } from './file-icon'
import type { FileNode } from './types'
import { collectAllFilePaths } from './utils'

interface Command {
    id: string
    labelEn: string
    labelZh: string
    category: string
    shortcut?: string
    action: () => void
}

interface CommandPaletteProps {
    open: boolean
    mode: 'commands' | 'files'
    commands: Command[]
    fileRoot: FileNode | null
    locale: string
    onClose: () => void
    onSelectFile: (path: string) => void
}

export const CommandPalette = React.memo(function CommandPalette({
    open,
    mode,
    commands,
    fileRoot,
    locale,
    onClose,
    onSelectFile,
}: CommandPaletteProps) {
    const [query, setQuery] = useState('')
    const [selectedIndex, setSelectedIndex] = useState(0)
    const inputRef = useRef<HTMLInputElement>(null)

    // Collect all file paths for quick open
    const allFilePaths = useMemo(() => {
        if (mode !== 'files' || !fileRoot) return []
        const paths = new Set<string>()
        collectAllFilePaths(fileRoot, paths)
        return Array.from(paths).sort()
    }, [mode, fileRoot])

    // Filter items based on query
    const filteredItems = useMemo(() => {
        const q = query.toLowerCase().trim()

        if (mode === 'files') {
            const files = q
                ? allFilePaths.filter(p => {
                    // Fuzzy match: all query chars appear in order
                    const name = p.toLowerCase()
                    let qi = 0
                    for (let i = 0; i < name.length && qi < q.length; i++) {
                        if (name[i] === q[qi]) qi++
                    }
                    return qi === q.length
                })
                : allFilePaths.slice(0, 50) // Show first 50 by default

            return files.slice(0, 50).map(p => ({
                id: p,
                label: p.split('/').pop() || p,
                detail: p,
                action: () => onSelectFile(p),
            }))
        }

        // Commands mode
        const items = q
            ? commands.filter(c => {
                const text = `${c.labelEn} ${c.labelZh} ${c.category}`.toLowerCase()
                return text.includes(q)
            })
            : commands

        return items.map(c => ({
            id: c.id,
            label: locale === 'zh' ? c.labelZh : c.labelEn,
            detail: c.shortcut || c.category,
            action: c.action,
        }))
    }, [mode, query, commands, allFilePaths, locale, onSelectFile])

    // Reset state when opened
    useEffect(() => {
        if (open) {
            setQuery('')
            setSelectedIndex(0)
            setTimeout(() => inputRef.current?.focus(), 50)
        }
    }, [open])

    // Keyboard navigation
    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
            onClose()
            return
        }
        if (e.key === 'ArrowDown') {
            e.preventDefault()
            setSelectedIndex(i => Math.min(i + 1, filteredItems.length - 1))
            return
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault()
            setSelectedIndex(i => Math.max(i - 1, 0))
            return
        }
        if (e.key === 'Enter' && filteredItems[selectedIndex]) {
            filteredItems[selectedIndex].action()
            onClose()
            return
        }
    }, [filteredItems, selectedIndex, onClose])

    // Reset selected index when query changes
    useEffect(() => {
        setSelectedIndex(0)
    }, [query])

    if (!open) return null

    return (
        <div className="fixed inset-0 z-50 flex justify-center pt-[15vh]" onClick={onClose}>
            <div
                className="h-fit w-[600px] max-w-[90vw] overflow-hidden rounded-md border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] shadow-2xl"
                onClick={e => e.stopPropagation()}
            >
                {/* Input */}
                <div className="flex items-center border-b border-[var(--fb-border)] px-3">
                    {mode === 'commands' && (
                        <span className="mr-1 text-[14px] text-[var(--fb-text)]">&gt;</span>
                    )}
                    <input
                        ref={inputRef}
                        type="text"
                        className="w-full bg-transparent py-2 text-[14px] text-[var(--fb-text)] outline-none placeholder:text-[var(--fb-text-muted)]"
                        placeholder={
                            mode === 'files'
                                ? (locale === 'zh' ? '输入文件名以搜索...' : 'Type a file name to search...')
                                : (locale === 'zh' ? '输入命令...' : 'Type a command...')
                        }
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                    />
                </div>

                {/* Results */}
                <div className="max-h-[300px] overflow-y-auto">
                    {filteredItems.length === 0 ? (
                        <div className="px-3 py-6 text-center text-[13px] text-[var(--fb-text-muted)]">
                            {locale === 'zh' ? '无匹配结果' : 'No matching results'}
                        </div>
                    ) : (
                        filteredItems.map((item, index) => (
                            <button
                                key={item.id}
                                type="button"
                                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left transition-colors ${
                                    index === selectedIndex
                                        ? 'bg-[var(--fb-bg-selection)] text-[var(--fb-text-active)]'
                                        : 'text-[var(--fb-text)] hover:bg-[var(--fb-bg-hover)]'
                                }`}
                                onClick={() => { item.action(); onClose() }}
                                onMouseEnter={() => setSelectedIndex(index)}
                            >
                                {mode === 'files' && (
                                    <FileIcon name={item.label} className="h-4 w-4 shrink-0" />
                                )}
                                <span className="min-w-0 flex-1 truncate text-[13px]">{item.label}</span>
                                <span className="shrink-0 text-[11px] text-[var(--fb-text-muted)]">{item.detail}</span>
                            </button>
                        ))
                    )}
                </div>
            </div>
        </div>
    )
})
