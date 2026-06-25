import React, { useCallback } from 'react'
import { Files, Search, List } from 'lucide-react'
import type { SidebarView } from './types'

interface ActivityBarProps {
    activeView: SidebarView
    sidebarVisible: boolean
    onViewChange: (view: SidebarView) => void
    locale: string
}

const items: { view: SidebarView; icon: React.ElementType; labelEn: string; labelZh: string }[] = [
    { view: 'explorer', icon: Files, labelEn: 'Explorer', labelZh: '资源管理器' },
    { view: 'search', icon: Search, labelEn: 'Search', labelZh: '搜索' },
    { view: 'outline', icon: List, labelEn: 'Outline', labelZh: '大纲' },
]

export const ActivityBar = React.memo(function ActivityBar({
    activeView,
    sidebarVisible,
    onViewChange,
    locale,
}: ActivityBarProps) {
    return (
        <div className="flex h-full w-[48px] shrink-0 flex-col items-center bg-[var(--fb-bg-activitybar)] py-1">
            {items.map(({ view, icon: Icon, labelEn, labelZh }) => {
                const isActive = sidebarVisible && activeView === view
                return (
                    <button
                        key={view}
                        type="button"
                        className={`relative flex h-[48px] w-full items-center justify-center transition-colors ${
                            isActive
                                ? 'text-[var(--fb-text-active)]'
                                : 'text-[var(--fb-text-muted)] hover:text-[var(--fb-text-active)]'
                        }`}
                        onClick={() => onViewChange(view)}
                        title={locale === 'zh' ? labelZh : labelEn}
                    >
                        {isActive && (
                            <div className="absolute left-0 top-[25%] h-[50%] w-[2px] bg-[var(--fb-text-active)]" />
                        )}
                        <Icon className="h-[22px] w-[22px]" strokeWidth={1.5} />
                    </button>
                )
            })}
        </div>
    )
})
