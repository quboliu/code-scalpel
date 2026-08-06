'use client'

// HF 式一级导航：横向胶囊 tab（激活 = 黑底白字，同 HF「Main」态）。
// 与左栏纵向筛选（子页各自的 FilterRail）构成「横一级 + 纵二级」布局范式
//（task 202607050155-console-monitor-redesign 追加轮：布局统一）。
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

export interface SectionTab {
    href: string
    label: string
    icon?: LucideIcon
    exact?: boolean
    /** 额外命中的路径前缀（如合并后的 workflows 归 skills） */
    aliases?: string[]
}

export function SectionTabs({ tabs, moduleLabel, moduleHint }: { tabs: SectionTab[]; moduleLabel: string; moduleHint?: string }) {
    const pathname = usePathname()
    const isActive = (tab: SectionTab) => {
        const hit = (href: string) => (tab.exact ? pathname === href : pathname === href || pathname.startsWith(href + '/'))
        return hit(tab.href) || (tab.aliases ?? []).some((alias) => pathname === alias || pathname.startsWith(alias + '/'))
    }
    return (
        <div className="mb-5 border-b border-gray-100 pb-3">
            <div className="mb-2.5 flex items-center gap-2 px-0.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{moduleLabel}</span>
                {moduleHint ? <span className="text-[11px] text-gray-300">· {moduleHint}</span> : null}
            </div>
            <nav className="flex flex-wrap items-center gap-1.5">
                {tabs.map((tab) => {
                    const Icon = tab.icon
                    const active = isActive(tab)
                    return (
                        <Link
                            key={tab.href}
                            href={tab.href}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors',
                                active
                                    ? 'bg-gray-950 font-medium text-white'
                                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-950',
                            )}
                            data-testid={`section-tab-${tab.href.split('/').pop() || 'root'}`}
                        >
                            {Icon ? <Icon className={cn('h-3.5 w-3.5', active ? 'text-white/80' : 'text-gray-400')} strokeWidth={1.9} /> : null}
                            {tab.label}
                        </Link>
                    )
                })}
            </nav>
        </div>
    )
}
