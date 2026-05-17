'use client'

import { type ReactNode } from 'react'
import { Info, Folder } from 'lucide-react'
import { cn } from '@/lib/utils'

export type SidebarTab = 'info' | 'files'

interface SidebarProps {
    tab: SidebarTab
    onTabChange: (next: SidebarTab) => void
    locale: string
    children: ReactNode
}

/**
 * 图谱模块右侧固定 360px 侧栏。
 * Info Tab：空闲态 ProjectOverview / 选中节点态 NodeInfo / 选中边态 EdgeInfo
 * Files Tab：由 graph 节点派生的文件树
 *
 * 设计参考：Understand-Anything Dashboard App.tsx 的 sidebarTab 模式。
 */
export function Sidebar({ tab, onTabChange, locale, children }: SidebarProps) {
    const isZh = locale === 'zh'
    return (
        <aside className="flex w-[360px] shrink-0 flex-col border-l border-border/40 bg-card">
            <div className="flex shrink-0 border-b border-border/40">
                <TabButton
                    active={tab === 'info'}
                    icon={<Info className="h-3.5 w-3.5" />}
                    label={isZh ? '信息' : 'Info'}
                    onClick={() => onTabChange('info')}
                />
                <TabButton
                    active={tab === 'files'}
                    icon={<Folder className="h-3.5 w-3.5" />}
                    label={isZh ? '文件' : 'Files'}
                    onClick={() => onTabChange('files')}
                />
            </div>
            <div className="flex flex-1 flex-col overflow-y-auto">{children}</div>
        </aside>
    )
}

function TabButton({
    active,
    icon,
    label,
    onClick,
}: {
    active: boolean
    icon: ReactNode
    label: string
    onClick: () => void
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'flex flex-1 items-center justify-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors',
                active
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
        >
            {icon}
            {label}
        </button>
    )
}
