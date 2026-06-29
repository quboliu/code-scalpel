'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import { extractMarkdownHeadings } from '@/components/doc-collection/markdown-headings'
import { api, type SpaceNode } from '@/lib/api'
import { SpaceFileKind } from '../_lib/file-kind'
import { getBaseName, getParentPath, joinPathWithName, getSafeFileName } from '../_lib/path'
import { SPACE_HEADING_PREFIX } from '../_lib/markdown-components'
import { useSpaceFile } from '../_hooks/use-space-file'
import { useSpaceCollab } from '../_hooks/use-space-collab'
import { useSpaceTree } from '../_hooks/use-space-tree'
import { useSpaceTabs } from '../_hooks/use-space-tabs'
import { SpaceLoadingState, SpaceErrorState, SpaceEmptyState } from './states/space-states'
import { SpaceOutline } from './outline/space-outline'
import { SpaceSidebar } from './sidebar/SpaceSidebar'
import { SpaceTabs } from './workspace/SpaceTabs'
import { SpaceToolbar, type CsvMode, type MarkdownMode } from './workspace/SpaceToolbar'
import { SpaceEditorHost } from './workspace/SpaceEditorHost'
import type { MarkdownEditorHandle } from './editors/MarkdownEditor'
import { SpaceLexiconPanel } from './lexicon/SpaceLexiconPanel'
import { useCodyPageContextStore } from '@/stores/useCodyPageContextStore'
import type { PageResource } from '@/lib/cody/page-context'
import { CodesetRightRail, type CodesetRightRailTab } from '@/components/codeset-workspace/CodesetRightRail'

interface SpaceShellProps {
    projectId: string
}

type ShellMode = MarkdownMode | CsvMode

// task 202605242300-space-editor-padding-control: localStorage key
// and default for the user-tunable editor horizontal padding.
// task 202605242335-space-padding-range-and-default: 默认 12 → 100，
// 上限 80 → 300（与 EditorPaddingControl 默认 max 同步）。
const EDITOR_PADDING_X_STORAGE_KEY = 'space.editor.padding-x'
// task 202605242345-space-padding-default-160: 100 → 160（用户偏好）
const EDITOR_PADDING_X_DEFAULT = 160
const EDITOR_PADDING_X_MAX = 300

type TreeContextAction = 'rename' | 'delete' | 'create-file' | 'create-directory'

function formatError(error: unknown): string {
    if (!error) return '未知错误'
    if (typeof error === 'string') return error
    if (error instanceof Error) return error.message
    return String(error)
}

function formatTreeActionError(error: unknown): string {
    const raw = formatError(error)
    if (raw.includes('space_conflict')) {
        return '文件已被他人修改，刷新后再试'
    }
    return raw
}

function inferKindFromPath(path: string): SpaceFileKind {
    const name = path.toLowerCase()
    if (name.endsWith('.md') || name.endsWith('.markdown')) return 'markdown'
    if (name.endsWith('.csv')) return 'csv'
    if (name.endsWith('.gv') || name.endsWith('.dot')) return 'graphviz'
    if (name.endsWith('.drawio')) return 'drawio'
    if (name.endsWith('.excalidraw')) return 'excalidraw'
    if (name.endsWith('.d2')) return 'd2'
    if (name.endsWith('.png') || name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.gif') || name.endsWith('.webp')) return 'image'
    if (name.endsWith('.svg')) return 'svg'
    return 'unknown'
}

export function SpaceShell({ projectId }: SpaceShellProps) {
    const setCodyExtraResources = useCodyPageContextStore((s) => s.setExtraResources)
    const {
        treeData,
        treeLoading,
        treeError,
        defaultPath,
        createDirectory,
        createFile,
        deleteItem,
        renameItem,
        refreshTree,
        mutationBusy,
    } = useSpaceTree()

    const rawTabs = useSpaceTabs(defaultPath)
    // task 202605241200-space-ux-polish: default to Live (rich in-place
    // editing) instead of Split — most users want the rendered view first
    // and treat raw source as the power-user toggle.
    const [markdownMode, setMarkdownMode] = useState<MarkdownMode>('live')
    const [csvMode, setCsvMode] = useState<CsvMode>('text')
    const [outlineOpen, setOutlineOpen] = useState(false)
    const [lexiconOpen, setLexiconOpen] = useState(false)
    const [codesetRail, setCodesetRail] = useState<CodesetRightRailTab | null>(null)
    const [activeHeadingId, setActiveHeadingId] = useState('')
    const [collabEnabled, setCollabEnabled] = useState(false)
    const markdownEditorRef = useRef<MarkdownEditorHandle | null>(null)
    // task 202605242300-space-editor-padding-control: user-tunable
    // horizontal padding for the markdown editor (Live/Split/Read).
    // Persisted in localStorage so it survives reload. CSS variable
    // injected on the workspace <section> root so all descendant
    // editors that opt in via `var(--space-editor-pad-x)` respond
    // in the same frame.
    const [editorPaddingX, setEditorPaddingX] = useState<number>(EDITOR_PADDING_X_DEFAULT)

    useEffect(() => {
        try {
            const raw = window.localStorage.getItem(EDITOR_PADDING_X_STORAGE_KEY)
            if (raw === null) return
            const parsed = Number.parseInt(raw, 10)
            if (Number.isFinite(parsed) && parsed >= 0 && parsed <= EDITOR_PADDING_X_MAX) {
                setEditorPaddingX(parsed)
            }
        } catch {
            // localStorage 可能在 iframe / 私密模式下抛错，忽略即可
        }
    }, [])

    useEffect(() => {
        try {
            window.localStorage.setItem(EDITOR_PADDING_X_STORAGE_KEY, String(editorPaddingX))
        } catch {
            // quota / disabled storage —— 不影响功能，忽略
        }
    }, [editorPaddingX])

    const tabs = useMemo(
        () => ({
            tabs: rawTabs.tabs,
            active: rawTabs.activeTabPath,
            open: rawTabs.openTab,
            close: rawTabs.closeTab,
            setActive: rawTabs.setActiveTab,
            renameTabPath: rawTabs.renameTabPath,
            renameTabPathPrefix: rawTabs.renameTabPathPrefix,
        }),
        [rawTabs],
    )

    const selectedPath = tabs.active
    const fileState = useSpaceFile(projectId, selectedPath)
    const fileKind = fileState.item?.file_kind ?? inferKindFromPath(selectedPath)
    const markdownContent = fileKind === 'markdown' ? fileState.contentData?.content ?? '' : ''
    const outlineHeadings = useMemo(
        () => (markdownContent ? extractMarkdownHeadings(markdownContent, SPACE_HEADING_PREFIX) : []),
        [markdownContent],
    )
    const markdownCollab = useSpaceCollab({
        codesetId: projectId,
        itemId: fileKind === 'markdown' ? fileState.item?.id ?? null : null,
        enabled: collabEnabled && fileKind === 'markdown',
    })

    useEffect(() => {
        setActiveHeadingId(outlineHeadings[0]?.id || '')
    }, [outlineHeadings])

    useEffect(() => {
        const resources: PageResource[] = [
            { type: 'codeset', id: projectId },
        ]
        if (selectedPath) {
            resources.push({
                type: 'space_file',
                id: selectedPath,
                name: getBaseName(selectedPath),
                path: selectedPath,
                file_kind: fileKind,
            })
        }
        setCodyExtraResources(resources)
        return () => setCodyExtraResources([])
    }, [fileKind, projectId, selectedPath, setCodyExtraResources])

    useEffect(() => {
        const container = markdownEditorRef.current?.scrollContainer
        if (!container || outlineHeadings.length === 0) return

        let frame = 0
        const updateActiveHeading = () => {
            frame = 0
            const isAtBottom = container.scrollHeight - container.scrollTop <= container.clientHeight + 2
            if (isAtBottom) {
                const lastId = outlineHeadings[outlineHeadings.length - 1]?.id || ''
                setActiveHeadingId((prev) => prev === lastId ? prev : lastId)
                return
            }

            const markerTop = container.getBoundingClientRect().top + 28
            let current = outlineHeadings[0]?.id || ''

            for (const heading of outlineHeadings) {
                const element = document.getElementById(heading.id)
                if (!element) continue
                if (element.getBoundingClientRect().top <= markerTop) {
                    current = heading.id
                } else {
                    break
                }
            }

            setActiveHeadingId((prev) => prev === current ? prev : current)
        }

        const onScroll = () => {
            if (frame) return
            frame = window.requestAnimationFrame(updateActiveHeading)
        }

        updateActiveHeading()
        container.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('resize', onScroll, { passive: true })

        return () => {
            container.removeEventListener('scroll', onScroll)
            window.removeEventListener('resize', onScroll)
            if (frame) window.cancelAnimationFrame(frame)
        }
    }, [fileKind, fileState.isLoading, markdownMode, outlineHeadings, selectedPath])

    useEffect(() => {
        const handleSaveShortcut = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && event.key === 's') {
                event.preventDefault()
                void fileState.save()
            }
        }

        window.addEventListener('keydown', handleSaveShortcut)
        return () => {
            window.removeEventListener('keydown', handleSaveShortcut)
        }
    }, [fileState.save])

    const closeAffectedTabs = useCallback(
        (path: string) => {
            tabs.tabs.forEach((tab) => {
                if (tab.path === path || tab.path.startsWith(`${path}/`)) {
                    tabs.close(tab.path)
                }
            })
        },
        [tabs],
    )

    const currentMode = (fileKind === 'markdown' ? markdownMode : csvMode) as MarkdownMode | CsvMode

    const handleSelectPath = useCallback(
        (path: string) => {
            const normalized = path.trim()
            if (!normalized) return
            tabs.open({ path: normalized })
        },
        [tabs],
    )

    const parentOrRoot = (path: string) => {
        if (!path) return ''
        return getParentPath(path)
    }

    const handleCreateFile = useCallback(
        async (parentPath = '') => {
            const name = window.prompt('请输入文件名（含扩展名）', 'untitled.md')
            if (!name) return
            const safeName = getSafeFileName(name)
            if (!safeName) {
                toast.error('文件名不能为空')
                return
            }
            const targetPath = joinPathWithName(parentPath, safeName)
            await createFile(parentPath, safeName, '')
            tabs.open({ path: targetPath })
            await refreshTree()
            toast.success('文件创建成功')
        },
        [createFile, refreshTree, tabs],
    )

    const handleCreateDirectory = useCallback(
        async (parentPath = '') => {
            const name = window.prompt('请输入目录名', 'new-folder')
            if (!name) return
            const safeName = getSafeFileName(name)
            if (!safeName) {
                toast.error('目录名不能为空')
                return
            }
            await createDirectory(parentPath, safeName)
            await refreshTree()
            toast.success('目录创建成功')
        },
        [createDirectory, refreshTree],
    )

    const handleUpload = useCallback(
        async (file: File, parentPath = '') => {
            const target = parentPath ? `${parentPath}/${file.name}` : file.name
            await api.space.upload(projectId, file, target)
            await refreshTree()
            toast.success('文件上传成功')
        },
        [projectId, refreshTree],
    )

    const handleTreeMove = useCallback(
        async (fromPath: string, targetDir: string) => {
            const baseName = getBaseName(fromPath)
            if (!baseName) return
            const toPath = joinPathWithName(targetDir, baseName)
            const expectedRevisionId = selectedPath === fromPath ? fileState.revisionId : undefined
            try {
                await renameItem({
                    fromPath,
                    toPath,
                    expectedRevisionId,
                })
                await refreshTree()

                if (selectedPath === fromPath) {
                    tabs.setActive(toPath)
                }
                if (selectedPath.startsWith(`${fromPath}/`)) {
                    tabs.renameTabPathPrefix(fromPath, toPath)
                }

                toast.success('移动成功')
            } catch (error) {
                toast.error(formatTreeActionError(error))
            }
        },
        [fileState.revisionId, joinPathWithName, selectedPath, renameItem, refreshTree, tabs],
    )

    const updateTabsByRename = useCallback(
        (node: SpaceNode, oldPath: string, newPath: string) => {
            if (node.type === 'directory') {
                tabs.renameTabPathPrefix(oldPath, newPath)
                return
            }
            tabs.renameTabPath(oldPath, newPath, newPath.split('/').pop())
        },
        [tabs],
    )

    const handleTreeAction = useCallback(
        async (path: string, action: TreeContextAction, value?: string, node?: SpaceNode) => {
            try {
                if (action === 'rename') {
                    const toPath = value?.trim()
                    if (!toPath) return
                    const expectedRevisionId = selectedPath === path ? fileState.revisionId : undefined
                    await renameItem({ fromPath: path, toPath, expectedRevisionId })
                    if (node) updateTabsByRename(node, path, toPath)
                    if (selectedPath === path) {
                        tabs.setActive(toPath)
                    }
                    await refreshTree()
                    toast.success('重命名成功')
                    return
                }

                if (action === 'delete' && node) {
                    const msg = node.type === 'directory' ? `确认删除目录「${node.name}」及其所有内容？` : `确认删除文件「${node.name}」？`
                    if (!window.confirm(msg)) return
                    const expectedRevisionId = selectedPath === path ? fileState.revisionId : undefined
                    await deleteItem(path, expectedRevisionId)
                    if (node.type === 'directory' || selectedPath === path) {
                        closeAffectedTabs(path)
                    }
                    await refreshTree()
                    toast.success('删除成功')
                    return
                }

                if (action === 'create-file' && node) {
                    const targetParent = node.type === 'directory' ? node.path : parentOrRoot(node.path)
                    await handleCreateFile(targetParent)
                    return
                }

                if (action === 'create-directory' && node) {
                    const targetParent = node.type === 'directory' ? node.path : parentOrRoot(node.path)
                    await handleCreateDirectory(targetParent)
                }
            } catch (error) {
                toast.error(formatTreeActionError(error))
            }
        },
        [
            deleteItem,
            fileState.revisionId,
            handleCreateDirectory,
            handleCreateFile,
            parentOrRoot,
            refreshTree,
            renameItem,
            selectedPath,
            tabs,
            closeAffectedTabs,
            updateTabsByRename,
        ],
    )

    const handleTreeModeChange = useCallback(
        (mode: MarkdownMode | CsvMode) => {
            if (fileKind === 'markdown') {
                setMarkdownMode(mode as MarkdownMode)
                return
            }
            if (fileKind === 'csv') {
                setCsvMode(mode as CsvMode)
            }
        },
        [fileKind],
    )

    const handleOutlineJump = useCallback((headingId: string) => {
        const container = markdownEditorRef.current?.scrollContainer
        const target = document.getElementById(headingId)
        if (!container || !target) return

        const containerTop = container.getBoundingClientRect().top
        const targetTop = target.getBoundingClientRect().top
        container.scrollTo({
            top: targetTop - containerTop + container.scrollTop - 16,
            behavior: 'smooth',
        })
        setActiveHeadingId(headingId)
    }, [])

    const handleToggleLexicon = useCallback(() => {
        setCodesetRail(null)
        setOutlineOpen(false)
        setLexiconOpen((prev) => !prev)
    }, [])

    const handleToggleOutline = useCallback(() => {
        setCodesetRail(null)
        setLexiconOpen(false)
        setOutlineOpen((prev) => !prev)
    }, [])

    const handleToggleCody = useCallback(() => {
        setLexiconOpen(false)
        setOutlineOpen(false)
        setCodesetRail((prev) => prev === 'cody' ? null : 'cody')
    }, [])

    const renderEditor = () => {
        if (!selectedPath) {
            return <SpaceEmptyState />
        }
        if (fileState.isLoading) {
            return <SpaceLoadingState />
        }
        if (fileState.error) {
            return (
                <SpaceErrorState
                    title="文件内容加载失败"
                    message={formatError(fileState.error)}
                    onRetry={fileState.refreshContent}
                />
            )
        }

                return (
                    <SpaceEditorHost
                        ref={markdownEditorRef}
                        projectId={projectId}
                        path={selectedPath}
                        fileKind={fileKind}
                        fileState={fileState as never}
                        markdownMode={markdownMode}
                        csvMode={csvMode}
                        collab={fileKind === 'markdown' ? markdownCollab : undefined}
                        headingIdPrefix={SPACE_HEADING_PREFIX}
                    />
                )
            }

    const outlineContent =
        fileKind === 'markdown' && fileState.contentData
            ? (
                <SpaceOutline
                    content={fileState.contentData.content}
                    headingPrefix={SPACE_HEADING_PREFIX}
                    activeHeadingId={activeHeadingId}
                    onJump={handleOutlineJump}
                />
            )
            : <p className="p-3 text-xs text-muted-foreground">当前内容无可生成大纲内容</p>

    const rootNode = treeData?.root

    if (treeLoading) {
        return <SpaceLoadingState />
    }

    if (treeError) {
        return (
            <SpaceErrorState
                title="文件树加载失败"
                message={formatError(treeError)}
                onRetry={() => {
                    refreshTree()
                }}
            />
        )
    }

    const treeEmpty = !rootNode?.children || rootNode.children.length === 0

    return (
        // 父级 <main> 是 immersive 的 `flex flex-1 flex-col overflow-hidden`，
        // 在 flex-col 容器里 child 用 `h-full` 不稳（取决于父的 intrinsic
        // height），用 `flex-1` 才能跟 files 路由一样可靠地撑满主区高度。
        // 外层加 `overflow-hidden` 防止 SpaceShell 本身变成 scroll container
        // —— 滚动职责完全交给左 aside 内部的 sidebar tree 容器和右 section
        // 内部的 editor 容器分别独立处理。
        <div className="flex flex-1 min-h-0 overflow-hidden bg-background">
            <aside className="w-[240px] shrink-0 border-r border-border bg-background">
                <SpaceSidebar
                    projectId={projectId}
                    treeData={rootNode}
                    selectedPath={selectedPath}
                    onSelect={handleSelectPath}
                    onCreateFile={handleCreateFile}
                    onMkdir={handleCreateDirectory}
                    onUpload={handleUpload}
                    onRename={(path, newPath) => {
                        const node = {
                            type: 'file' as const,
                            path,
                            name: path.split('/').pop() || path,
                        }
                        void handleTreeAction(path, 'rename', newPath, node)
                    }}
                    onDelete={(path, node) => void handleTreeAction(path, 'delete', undefined, node)}
                    onContextMenu={(path, action, value, node) => {
                        void handleTreeAction(path, action, value, node)
                    }}
                    onMove={handleTreeMove}
                    busy={mutationBusy}
                />
            </aside>
            <section
                className="min-h-0 flex min-w-0 flex-1 flex-col"
                // task 202605242300: inject editor padding as a CSS variable
                // so every descendant editor that opts in (via
                // `paddingInline: var(--space-editor-pad-x, 12px)`) updates
                // in the same frame, no props drilling required.
                style={{ ['--space-editor-pad-x' as string]: `${editorPaddingX}px` }}
            >
                <SpaceTabs
                    tabsState={{
                        ...tabs,
                        tabs: tabs.tabs.map((tab) => ({
                            ...tab,
                            dirty: tab.path === selectedPath && fileState.isDirty,
                        })),
                    }}
                />
                <SpaceToolbar
                    path={selectedPath}
                    fileKind={fileKind}
                    dirty={fileState.isDirty}
                    saving={fileState.isSaving}
                    mode={currentMode}
                    onSave={fileState.save}
                    onModeChange={handleTreeModeChange}
                    outlineOpen={outlineOpen}
                    onToggleOutline={handleToggleOutline}
                    collabEnabled={fileKind === 'markdown' ? collabEnabled : undefined}
                    collabStatus={fileKind === 'markdown' ? markdownCollab.status : undefined}
                    onToggleCollab={fileKind === 'markdown' ? () => setCollabEnabled((prev) => !prev) : undefined}
                    paddingX={editorPaddingX}
                    onPaddingXChange={setEditorPaddingX}
                    paddingDefault={EDITOR_PADDING_X_DEFAULT}
                    showPadding={fileKind === 'markdown'}
                    lexiconOpen={lexiconOpen}
                    onToggleLexicon={handleToggleLexicon}
                    codyOpen={codesetRail === 'cody'}
                    onToggleCody={handleToggleCody}
                />
                <div className="min-h-0 flex-1 overflow-hidden border-t border-border">
                    {treeEmpty ? <SpaceEmptyState /> : renderEditor()}
                </div>
            </section>
            {codesetRail === 'cody' ? (
                <CodesetRightRail
                    projectId={projectId}
                    activePath={selectedPath}
                    selection={null}
                    activeTab="cody"
                    onTabChange={setCodesetRail}
                    onClose={() => setCodesetRail(null)}
                    annotationsEnabled={false}
                    codyContext={{
                        surface: 'space',
                        title: 'Space',
                        activePath: selectedPath,
                    }}
                />
            ) : lexiconOpen ? (
                <SpaceLexiconPanel
                    projectId={projectId}
                    onClose={() => setLexiconOpen(false)}
                />
            ) : outlineOpen ? (
                // outline 右栏与左侧 sidebar 同样需要 min-h-0 + overflow-auto
                // 才能在大纲条目多时独立滚动；否则外层 overflow-hidden 会剪
                // 掉超出部分。
                <aside className="w-[240px] shrink-0 overflow-y-auto border-l border-border bg-background">
                    {outlineContent}
                </aside>
            ) : null}
        </div>
    )
}
