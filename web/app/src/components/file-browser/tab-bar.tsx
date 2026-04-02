import React, { useCallback } from 'react'
import { X } from 'lucide-react'
import { FileIcon } from './file-icon'
import type { Tab } from './types'

interface TabBarProps {
    tabs: Tab[]
    activeTabId: string | null
    onActivate: (id: string) => void
    onClose: (id: string) => void
    onDoubleClick: (id: string) => void
}

const TabItem = React.memo(function TabItem({
    tab,
    isActive,
    onActivate,
    onClose,
    onDoubleClick,
}: {
    tab: Tab
    isActive: boolean
    onActivate: (id: string) => void
    onClose: (id: string) => void
    onDoubleClick: (id: string) => void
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

    return (
        <div
            className={`group flex h-[35px] cursor-pointer items-center gap-1.5 border-r border-[#252526] px-3 text-[13px] transition-colors ${
                isActive
                    ? 'bg-[#1e1e1e] text-[#ffffff]'
                    : 'bg-[#2d2d2d] text-[#969696] hover:bg-[#2d2d2d]/80'
            }`}
            onClick={handleClick}
            onDoubleClick={handleDblClick}
        >
            <FileIcon name={tab.name} className="h-4 w-4 shrink-0" />
            <span className={`max-w-[120px] truncate ${tab.isPreview ? 'italic' : ''}`}>
                {tab.name}
            </span>
            <button
                type="button"
                className="ml-1 flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-0 hover:bg-[#3c3c3c] group-hover:opacity-100"
                onClick={handleClose}
                style={{ opacity: isActive ? undefined : undefined }}
            >
                <X className="h-3.5 w-3.5" />
            </button>
        </div>
    )
})

export const TabBar = React.memo(function TabBar({
    tabs,
    activeTabId,
    onActivate,
    onClose,
    onDoubleClick,
}: TabBarProps) {
    if (tabs.length === 0) return null

    return (
        <div className="flex h-[35px] shrink-0 items-end overflow-x-auto bg-[#252526] scrollbar-none">
            {tabs.map(tab => (
                <TabItem
                    key={tab.id}
                    tab={tab}
                    isActive={tab.id === activeTabId}
                    onActivate={onActivate}
                    onClose={onClose}
                    onDoubleClick={onDoubleClick}
                />
            ))}
        </div>
    )
})
