import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, FileText, Folder } from 'lucide-react'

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
    onReveal,
    onOpenCode,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    onReveal: (nodeId: string) => void
    onOpenCode: (selection: CardsSelection) => void
}) {
    const entries = useMemo(() => buildCardsFileTree(model.files), [model.files])
    const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
    const revealTimerRef = useRef<number | null>(null)
    const totalFiles = useMemo(() => countTreeFiles(entries), [entries])

    useEffect(() => {
        return () => {
            if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current)
        }
    }, [])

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
                <div className={styles.fileTree} data-testid="ua-cards-file-tree">
                    {entries.map((entry) => (
                        <FileTreeRow
                            key={entry.path}
                            entry={entry}
                            depth={0}
                            expanded={expanded}
                            locale={locale}
                            onToggleFolder={toggleFolder}
                            onRevealFile={revealFile}
                            onOpenFile={openFile}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}

function FileTreeRow({
    entry,
    depth,
    expanded,
    locale,
    onToggleFolder,
    onRevealFile,
    onOpenFile,
}: {
    entry: FileTreeEntry
    depth: number
    expanded: Set<string>
    locale: CardsLocale
    onToggleFolder: (path: string) => void
    onRevealFile: (file: CardsFile) => void
    onOpenFile: (file: CardsFile) => void
}) {
    const paddingLeft = 10 + depth * 14

    if (entry.type === 'folder') {
        const isExpanded = expanded.has(entry.path)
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
                        onToggleFolder={onToggleFolder}
                        onRevealFile={onRevealFile}
                        onOpenFile={onOpenFile}
                    />
                ))}
            </>
        )
    }

    return (
        <button
            type="button"
            className={styles.fileTreeFile}
            style={{ paddingLeft }}
            title={`${entry.path} - ${locale.fileExplorer.doubleClickToOpen}`}
            onClick={() => onRevealFile(entry.file)}
            onDoubleClick={() => onOpenFile(entry.file)}
            data-testid="ua-cards-file-tree-file"
        >
            <span className={styles.swatch} style={{ background: entry.file.color }} />
            <FileText />
            <span>{entry.name}</span>
            <em>{entry.file.symbolCount}</em>
        </button>
    )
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
