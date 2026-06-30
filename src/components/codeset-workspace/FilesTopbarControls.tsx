'use client'

import type { CSSProperties, ElementType } from 'react'
import { Code2, GitBranch, Maximize2, SidebarClose, SidebarOpen, StickyNote } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { useImmersive } from '@/components/layout/immersive-mode'
import { useFilesTopbarControlsStore } from '@/stores/useFilesTopbarControlsStore'
import type { ViewMode } from '@/components/file-browser/types'

interface TopbarActionButtonProps {
    label: string
    icon: ElementType
    active?: boolean
    disabled?: boolean
    revealWhenActive?: boolean
    onClick?: () => void
}

function TopbarActionButton({
    label,
    icon: Icon,
    active = false,
    disabled = false,
    revealWhenActive = false,
    onClick,
}: TopbarActionButtonProps) {
    const revealLabel = active && revealWhenActive
    const buttonStyle = {
        width: revealLabel ? 76 : active ? 38 : 30,
    } satisfies CSSProperties

    return (
        <button
            type="button"
            aria-pressed={active}
            aria-label={label}
            title={label}
            disabled={disabled}
            onClick={onClick}
            className={cn(
                'inline-flex h-7 min-w-0 items-center justify-center overflow-hidden rounded-full outline-none transition-[width,background-color,color,box-shadow] duration-300 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                active
                    ? 'bg-gray-100 text-gray-950'
                    : 'text-gray-500 hover:bg-gray-100 hover:text-gray-950 focus-visible:ring-2 focus-visible:ring-gray-300',
                disabled && 'cursor-not-allowed opacity-45',
            )}
            style={buttonStyle}
        >
            <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            <span className={cn(revealLabel ? 'ml-1.5 truncate text-[11px] font-semibold' : 'sr-only')}>{label}</span>
        </button>
    )
}

export function FilesTopbarControls() {
    const { locale } = useI18n()
    const { toggleImmersive } = useImmersive()
    const {
        visible,
        selectedPath,
        sidebarVisible,
        viewMode,
        notesOpen,
        toggleSidebar,
        setMode,
        toggleNotes,
    } = useFilesTopbarControlsStore()
    const zh = locale === 'zh'
    const hasSelectedFile = Boolean(selectedPath)

    if (!visible) return null

    const changeMode = (mode: ViewMode) => {
        if (!hasSelectedFile || viewMode === mode) return
        setMode?.(mode)
    }

    return (
        <div
            data-testid="files-topbar-controls"
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-gray-50/90 px-1 py-1 text-gray-500"
            aria-label={zh ? '源码视图工具' : 'Source view tools'}
        >
            <TopbarActionButton
                label={sidebarVisible ? (zh ? '隐藏侧栏' : 'Hide sidebar') : (zh ? '显示侧栏' : 'Show sidebar')}
                icon={sidebarVisible ? SidebarClose : SidebarOpen}
                active={sidebarVisible}
                disabled={!toggleSidebar}
                onClick={() => toggleSidebar?.()}
            />
            {hasSelectedFile ? (
                <>
                    <TopbarActionButton
                        label={zh ? '代码' : 'Code'}
                        icon={Code2}
                        active={viewMode === 'code'}
                        revealWhenActive
                        disabled={!setMode}
                        onClick={() => changeMode('code')}
                    />
                    <TopbarActionButton
                        label={zh ? '分析' : 'Analysis'}
                        icon={GitBranch}
                        active={viewMode === 'analysis'}
                        revealWhenActive
                        disabled={!setMode}
                        onClick={() => changeMode('analysis')}
                    />
                </>
            ) : null}
            <TopbarActionButton
                label={zh ? '沉浸模式' : 'Immersive mode'}
                icon={Maximize2}
                onClick={toggleImmersive}
            />
            <TopbarActionButton
                label={zh ? '批注' : 'Notes'}
                icon={StickyNote}
                active={notesOpen}
                revealWhenActive
                disabled={!toggleNotes || !hasSelectedFile}
                onClick={() => toggleNotes?.()}
            />
        </div>
    )
}
