import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, FileText, Folder, Search, X } from 'lucide-react'

import styles from '../../cards.module.css'
import type { CardsFile, CardsGraphModel, CardsSelection } from '../../lib/cardsModel'
import type { CardsLocale } from '../../lib/locales'
import { normalizeSourcePath } from '../../lib/cardsViewUtils'
import { PanelTitle } from './CardsPanelPrimitives'

type FileTreeEntry =
    | {
        type: 'folder'
        name: string
        path: string
        children: FileTreeEntry[]
    }
    | {
        type: 'file'
        name: string
        path: string
        file: CardsFile
        children: []
    }

export function FilesPanel({
    model,
    locale,
    activeSelection,
    onReveal,
    onOpenCode,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    activeSelection: CardsSelection | null
    onReveal: (nodeId: string) => void
    onOpenCode: (selection: CardsSelection) => void
}) {
    const entries = useMemo(() => buildCardsFileTree(model.files), [model.files])
    const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
    const [searchQuery, setSearchQuery] = useState('')
    const revealTimerRef = useRef<number | null>(null)
    const totalFiles = useMemo(() => countTreeFiles(entries), [entries])
    const activeFilePath = useMemo(() => activeFileTreePath(activeSelection, model.files), [activeSelection, model.files])
    const normalizedSearchQuery = searchQuery.trim().toLowerCase()
    const visibleEntries = useMemo(() => (
        normalizedSearchQuery ? filterFileTree(entries, normalizedSearchQuery) : entries
    ), [entries, normalizedSearchQuery])
    const visibleFiles = useMemo(() => countTreeFiles(visibleEntries), [visibleEntries])
    const isSearching = normalizedSearchQuery.length > 0

    useEffect(() => {
        return () => {
            if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current)
        }
    }, [])

    useEffect(() => {
        if (!activeFilePath) return
        const parentPaths = parentFolderPaths(activeFilePath)
        if (parentPaths.length === 0) return
        setExpanded((current) => {
            let changed = false
            const next = new Set(current)
            for (const path of parentPaths) {
                if (!next.has(path)) {
                    next.add(path)
                    changed = true
                }
            }
            return changed ? next : current
        })
    }, [activeFilePath])

    const toggleFolder = (folderPath: string) => {
        setExpanded((current) => {
            const next = new Set(current)
            if (next.has(folderPath)) next.delete(folderPath)
            else next.add(folderPath)
            return next
        })
    }

    const revealFile = (file: CardsFile) => {
        if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current)
        revealTimerRef.current = window.setTimeout(() => {
            onReveal(file.nodeId)
            revealTimerRef.current = null
        }, 180)
    }

    const openFile = (file: CardsFile) => {
        if (revealTimerRef.current !== null) {
            window.clearTimeout(revealTimerRef.current)
            revealTimerRef.current = null
        }
        onReveal(file.nodeId)
        const selection = model.nodeToSelection.get(file.nodeId)
        if (selection?.kind === 'file') onOpenCode(selection)
    }

    return (
        <div className={styles.panelBody} data-testid="ua-cards-sidebar-files-panel">
            <PanelTitle
                eyebrow={locale.tabs.files}
                title={locale.fileExplorer.analyzedFiles}
                subtitle={`${totalFiles} ${locale.fileExplorer.filesFromGraph}`}
            />
            {entries.length === 0 ? (
                <div className={styles.emptyPanel}>{locale.fileExplorer.noFilePathsFound}</div>
            ) : (
                <>
                    <div className={styles.fileSearchBar}>
                        <Search />
                        <input
                            value={searchQuery}
                            onChange={(event) => setSearchQuery(event.target.value)}
                            placeholder={locale.fileExplorer.searchPlaceholder}
                            aria-label={locale.fileExplorer.searchPlaceholder}
                            data-testid="ua-cards-file-search-input"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                title={locale.fileExplorer.clearSearch}
                                aria-label={locale.fileExplorer.clearSearch}
                                data-testid="ua-cards-file-search-clear"
                            >
                                <X />
                            </button>
                        )}
                    </div>
                    {isSearching && (
                        <div className={styles.fileSearchMeta} data-testid="ua-cards-file-search-count">
                            {visibleFiles} {locale.fileExplorer.matchingFiles}
                        </div>
                    )}
                    {visibleEntries.length === 0 ? (
                        <div className={styles.fileTreeEmpty} data-testid="ua-cards-file-search-empty">
                            <strong>{locale.fileExplorer.noSearchResults}</strong>
                            <span>{locale.fileExplorer.tryDifferentSearch}</span>
                        </div>
                    ) : (
                        <div className={styles.fileTree} data-testid="ua-cards-file-tree">
                            {visibleEntries.map((entry) => (
                                <FileTreeRow
                                    key={entry.path}
                                    entry={entry}
                                    depth={0}
                                    expanded={expanded}
                                    locale={locale}
                                    activeFilePath={activeFilePath}
                                    forceExpanded={isSearching}
                                    onToggleFolder={toggleFolder}
                                    onRevealFile={revealFile}
                                    onOpenFile={openFile}
                                />
                            ))}
                        </div>
                    )}
                </>
            )}
        </div>
    )
}

function FileTreeRow({
    entry,
    depth,
    expanded,
    locale,
    activeFilePath,
    forceExpanded,
    onToggleFolder,
    onRevealFile,
    onOpenFile,
}: {
    entry: FileTreeEntry
    depth: number
    expanded: Set<string>
    locale: CardsLocale
    activeFilePath: string | null
    forceExpanded: boolean
    onToggleFolder: (path: string) => void
    onRevealFile: (file: CardsFile) => void
    onOpenFile: (file: CardsFile) => void
}) {
    const paddingLeft = 10 + depth * 14

    if (entry.type === 'folder') {
        const isExpanded = forceExpanded || expanded.has(entry.path)
        return (
            <>
                <button
                    type="button"
                    className={styles.fileTreeFolder}
                    style={{ paddingLeft }}
                    title={entry.path}
                    onClick={() => onToggleFolder(entry.path)}
                    aria-expanded={isExpanded}
                    data-testid="ua-cards-file-tree-folder"
                >
                    {isExpanded ? <ChevronDown /> : <ChevronRight />}
                    <Folder />
                    <span>{entry.name}</span>
                    <em>{countTreeFiles(entry.children)}</em>
                </button>
                {isExpanded && entry.children.map((child) => (
                    <FileTreeRow
                        key={child.path}
                        entry={child}
                        depth={depth + 1}
                        expanded={expanded}
                        locale={locale}
                        activeFilePath={activeFilePath}
                        forceExpanded={forceExpanded}
                        onToggleFolder={onToggleFolder}
                        onRevealFile={onRevealFile}
                        onOpenFile={onOpenFile}
                    />
                ))}
            </>
        )
    }

    const isActive = entry.path === activeFilePath

    return (
        <button
            type="button"
            className={isActive ? `${styles.fileTreeFile} ${styles.fileTreeFileActive}` : styles.fileTreeFile}
            style={{ paddingLeft }}
            title={`${entry.path} - ${locale.fileExplorer.doubleClickToOpen}`}
            onClick={() => onRevealFile(entry.file)}
            onDoubleClick={() => onOpenFile(entry.file)}
            aria-current={isActive ? 'true' : undefined}
            data-testid="ua-cards-file-tree-file"
        >
            <span className={styles.swatch} style={{ background: entry.file.color }} />
            <FileText />
            <span>{entry.name}</span>
            <em>{entry.file.symbolCount}</em>
        </button>
    )
}

function activeFileTreePath(selection: CardsSelection | null, files: CardsFile[]): string | null {
    if (!selection) return null
    if (selection.kind === 'file') return normalizeFileTreePath(selection.file.id)
    if (selection.kind !== 'symbol') return null
    const selectedFileId = selection.file?.id
        ?? files.find((file) => file.symbols.some((symbol) => symbol.id === selection.symbol.id || symbol.nodeId === selection.symbol.nodeId))?.id
    return selectedFileId ? normalizeFileTreePath(selectedFileId) : null
}

function buildCardsFileTree(files: CardsFile[]): FileTreeEntry[] {
    const root: Extract<FileTreeEntry, { type: 'folder' }> = { type: 'folder', name: '', path: '', children: [] }
    const folders = new Map<string, Extract<FileTreeEntry, { type: 'folder' }>>([['', root]])
    const dedupedFiles = new Map<string, CardsFile>()

    for (const file of files) {
        const path = normalizeFileTreePath(file.id)
        if (!path) continue
        const existing = dedupedFiles.get(path)
        if (!existing || file.symbolCount > existing.symbolCount) dedupedFiles.set(path, file)
    }

    for (const [path, file] of Array.from(dedupedFiles.entries())) {
        const parts = path.split('/')
        let parent = root
        let currentPath = ''
        for (let index = 0; index < parts.length; index += 1) {
            const name = parts[index]
            currentPath = currentPath ? `${currentPath}/${name}` : name
            const isFile = index === parts.length - 1
            if (isFile) {
                parent.children.push({
                    type: 'file',
                    name,
                    path: currentPath,
                    file,
                    children: [],
                })
                continue
            }

            let folder = folders.get(currentPath)
            if (!folder) {
                folder = { type: 'folder', name, path: currentPath, children: [] }
                folders.set(currentPath, folder)
                parent.children.push(folder)
            }
            parent = folder
        }
    }

    return sortFileTree(root.children)
}

function normalizeFileTreePath(filePath: string): string | null {
    const normalized = normalizeSourcePath(filePath).replace(/^\.\//, '').replace(/^\/+/, '')
    if (!normalized || normalized === '.' || normalized.includes('\0')) return null
    if (normalized.split('/').some((part) => part === '..' || part.length === 0)) return null
    return normalized
}

function sortFileTree(entries: FileTreeEntry[]): FileTreeEntry[] {
    return [...entries]
        .sort((a, b) => {
            if (a.type !== b.type) return a.type === 'folder' ? -1 : 1
            return a.name.localeCompare(b.name)
        })
        .map((entry) => entry.type === 'folder' ? { ...entry, children: sortFileTree(entry.children) } : entry)
}

function countTreeFiles(entries: FileTreeEntry[]): number {
    return entries.reduce((count, entry) => count + (entry.type === 'file' ? 1 : countTreeFiles(entry.children)), 0)
}

function parentFolderPaths(filePath: string): string[] {
    const parts = filePath.split('/')
    parts.pop()
    const paths: string[] = []
    let current = ''
    for (const part of parts) {
        current = current ? `${current}/${part}` : part
        paths.push(current)
    }
    return paths
}

function filterFileTree(entries: FileTreeEntry[], query: string): FileTreeEntry[] {
    const filtered: FileTreeEntry[] = []
    for (const entry of entries) {
        if (entry.type === 'file') {
            const haystack = `${entry.name}\n${entry.path}`.toLowerCase()
            if (haystack.includes(query)) filtered.push(entry)
            continue
        }

        const children = filterFileTree(entry.children, query)
        if (children.length > 0) {
            filtered.push({ ...entry, children })
        }
    }
    return filtered
}
