import React, { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { FileIcon } from './file-icon'
import type { Tab } from './types'

/* ─── Context Menu ──────────────────────────────────────────── */

interface ContextMenuState {
    tabId: string
    x: number
    y: number
}

interface TabBarProps {
    tabs: Tab[]
    activeTabId: string | null
    locale: string
    onActivate: (id: string) => void
    onClose: (id: string) => void
    onDoubleClick: (id: string) => void
    onCloseOthers: (id: string) => void
    onCloseToRight: (id: string) => void
    onCloseAll: () => void
    onReorder: (fromId: string, toId: string) => void
}

/* ─── Tab Item ──────────────────────────────────────────────── */

const TabItem = React.memo(function TabItem({
    tab,
    isActive,
    onActivate,
    onClose,
    onDoubleClick,
    onContextMenu,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
    dropIndicator,
}: {
    tab: Tab
    isActive: boolean
    onActivate: (id: string) => void
    onClose: (id: string) => void
    onDoubleClick: (id: string) => void
    onContextMenu: (e: React.MouseEvent, id: string) => void
    onDragStart: (e: React.DragEvent, id: string) => void
    onDragOver: (e: React.DragEvent, id: string) => void
    onDrop: (e: React.DragEvent, id: string) => void
    onDragEnd: () => void
    dropIndicator: 'left' | 'right' | null
}) {
    const handleClose = useCallback((e: React.MouseEvent) => {
        e.stopPropagation()
        onClose(tab.id)
    }, [tab.id, onClose])

    const handleClick = useCallback(() => {
        onActivate(tab.id)
    }, [tab.id, onActivate])

    const handleDblClick = useCallback(() => {
        onDoubleClick(tab.id)
    }, [tab.id, onDoubleClick])

    const handleCtxMenu = useCallback((e: React.MouseEvent) => {
        e.preventDefault()
        onContextMenu(e, tab.id)
    }, [tab.id, onContextMenu])

    return (
        <div
            className={`group relative flex h-[35px] cursor-pointer items-center gap-1.5 border-r border-[var(--fb-bg-secondary)] px-3 text-[13px] transition-colors ${
                isActive
                    ? 'bg-[var(--fb-bg)] text-[var(--fb-text-active)]'
                    : 'bg-[var(--fb-bg-tertiary)] text-[var(--fb-text-inactive)] hover:bg-[var(--fb-bg-hover)]'
            }`}
            onClick={handleClick}
            onDoubleClick={handleDblClick}
            onContextMenu={handleCtxMenu}
            draggable
            onDragStart={(e) => onDragStart(e, tab.id)}
            onDragOver={(e) => onDragOver(e, tab.id)}
            onDrop={(e) => onDrop(e, tab.id)}
            onDragEnd={onDragEnd}
        >
            {/* Drop indicator lines */}
            {dropIndicator === 'left' && (
                <div className="absolute left-0 top-[4px] bottom-[4px] w-[2px] bg-[var(--fb-drop-indicator)] z-10" />
            )}
            {dropIndicator === 'right' && (
                <div className="absolute right-0 top-[4px] bottom-[4px] w-[2px] bg-[var(--fb-drop-indicator)] z-10" />
            )}
            <FileIcon name={tab.name} className="h-4 w-4 shrink-0" />
            <span className={`max-w-[120px] truncate ${tab.isPreview ? 'italic' : ''}`}>
                {tab.name}
            </span>
            <button
                type="button"
                className="ml-1 flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-0 hover:bg-[var(--fb-bg-input)] group-hover:opacity-100"
                onClick={handleClose}
            >
                <X className="h-3.5 w-3.5" />
            </button>
        </div>
    )
})

/* ─── Tab Bar ───────────────────────────────────────────────── */

export const TabBar = React.memo(function TabBar({
    tabs,
    activeTabId,
    locale,
    onActivate,
    onClose,
    onDoubleClick,
    onCloseOthers,
    onCloseToRight,
    onCloseAll,
    onReorder,
}: TabBarProps) {
    const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null)
    const [dragOverId, setDragOverId] = useState<string | null>(null)
    const [dropSide, setDropSide] = useState<'left' | 'right'>('left')
    const dragSourceId = useRef<string | null>(null)
    const menuRef = useRef<HTMLDivElement>(null)

    // Close context menu on outside click
    useEffect(() => {
        if (!ctxMenu) return
        const handler = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setCtxMenu(null)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [ctxMenu])

    const handleContextMenu = useCallback((e: React.MouseEvent, tabId: string) => {
        setCtxMenu({ tabId, x: e.clientX, y: e.clientY })
    }, [])

    const execCtx = useCallback((action: () => void) => {
        action()
        setCtxMenu(null)
    }, [])

    // Drag handlers
    const handleDragStart = useCallback((e: React.DragEvent, id: string) => {
        dragSourceId.current = id
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', id)
        // Make the dragged element semi-transparent
        const el = e.currentTarget as HTMLElement
        requestAnimationFrame(() => { el.style.opacity = '0.4' })
    }, [])

    const handleDragOver = useCallback((e: React.DragEvent, id: string) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        if (id === dragSourceId.current) {
            setDragOverId(null)
            return
        }
        // Determine left/right based on mouse position within the tab
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
        const midX = rect.left + rect.width / 2
        setDropSide(e.clientX < midX ? 'left' : 'right')
        setDragOverId(id)
    }, [])

    const handleDrop = useCallback((e: React.DragEvent, targetId: string) => {
        e.preventDefault()
        const fromId = dragSourceId.current
        if (fromId && fromId !== targetId) {
            onReorder(fromId, targetId)
        }
        setDragOverId(null)
        dragSourceId.current = null
    }, [onReorder])

    const handleDragEnd = useCallback(() => {
        setDragOverId(null)
        dragSourceId.current = null
    }, [])

    if (tabs.length === 0) return null

    const ctxTab = ctxMenu ? tabs.find(t => t.id === ctxMenu.tabId) : null

    const menuItems = ctxMenu ? [
        { label: locale === 'zh' ? '关闭' : 'Close', action: () => onClose(ctxMenu.tabId) },
        { label: locale === 'zh' ? '关闭其他' : 'Close Others', action: () => onCloseOthers(ctxMenu.tabId) },
        { label: locale === 'zh' ? '关闭右侧' : 'Close to the Right', action: () => onCloseToRight(ctxMenu.tabId) },
        { label: locale === 'zh' ? '关闭所有' : 'Close All', action: () => onCloseAll() },
        { label: '---' },
        { label: locale === 'zh' ? '复制路径' : 'Copy Path', action: () => { if (ctxTab) navigator.clipboard.writeText(ctxTab.path) } },
    ] : []

    return (
        <>
            <div className="flex h-[35px] shrink-0 items-end overflow-x-auto bg-[var(--fb-bg-secondary)] scrollbar-none">
                {tabs.map(tab => (
                    <TabItem
                        key={tab.id}
                        tab={tab}
                        isActive={tab.id === activeTabId}
                        onActivate={onActivate}
                        onClose={onClose}
                        onDoubleClick={onDoubleClick}
                        onContextMenu={handleContextMenu}
                        onDragStart={handleDragStart}
                        onDragOver={handleDragOver}
                        onDrop={handleDrop}
                        onDragEnd={handleDragEnd}
                        dropIndicator={dragOverId === tab.id ? dropSide : null}
                    />
                ))}
            </div>

            {/* Context Menu */}
            {ctxMenu && (
                <div
                    ref={menuRef}
                    className="fixed z-50 min-w-[180px] rounded-md border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] py-1 shadow-xl"
                    style={{ left: ctxMenu.x, top: ctxMenu.y }}
                >
                    {menuItems.map((item, i) =>
                        item.label === '---' ? (
                            <div key={i} className="my-1 h-px bg-[var(--fb-bg-input)]" />
                        ) : (
                            <button
                                key={i}
                                type="button"
                                className="flex w-full items-center px-3 py-1.5 text-left text-[13px] text-[var(--fb-text)] hover:bg-[var(--fb-bg-ctx-hover)] transition-colors"
                                onClick={() => execCtx(item.action!)}
                            >
                                {item.label}
                            </button>
                        )
                    )}
                </div>
            )}
        </>
    )
})
