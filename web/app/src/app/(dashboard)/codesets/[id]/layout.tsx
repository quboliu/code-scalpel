'use client'

import Link from 'next/link'
import { useParams, usePathname } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
    Bot,
    BookOpenText,
    ChevronRight,
    LayoutDashboard,
    GitBranch,
    FolderOpen,
    MessageSquare,
    Flame,
    Library,
} from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useImmersive } from '@/components/layout/immersive-mode'

export default function CodesetDetailLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { t, locale } = useI18n()
    const params = useParams()
    const pathname = usePathname()
    const codesetId = params.id as string

    const { data: project } = useQuery({
        queryKey: ['project', codesetId],
        queryFn: () => api.projects.get(codesetId),
    })

    // task 202605201047: 「上传」不再作为独立标签页，上传能力收进概览页弹窗。
    const tabs = [
        { href: `/codesets/${codesetId}`, label: t('layout.overview'), exact: true, icon: LayoutDashboard },
        { href: `/codesets/${codesetId}/graph`, label: t('layout.graph'), icon: GitBranch },
        { href: `/codesets/${codesetId}/files`, label: t('layout.files'), icon: FolderOpen },
        { href: `/codesets/${codesetId}/space`, label: t('layout.space'), icon: Library },
        { href: `/codesets/${codesetId}/lexicon`, label: locale === 'zh' ? '术语册' : 'Lexicon', icon: BookOpenText },
        { href: `/codesets/${codesetId}/qa`, label: t('layout.qa'), icon: MessageSquare },
        { href: `/codesets/${codesetId}/agent`, label: t('layout.agent'), icon: Bot },
        { href: `/codesets/${codesetId}/profile`, label: t('layout.profile'), icon: Flame },
    ]

    // Sub-routes that should activate the graph tab
    const graphSubRoutes = ['/explorer', '/catalog', '/query', '/insights']

    const isTabActive = (tab: { href: string; exact?: boolean }) => {
        if (tab.exact) return pathname === tab.href
        // Graph tab is also active for its sub-module routes
        if (tab.href === `/codesets/${codesetId}/graph`) {
            if (pathname === tab.href || pathname.startsWith(tab.href + '/')) return true
            return graphSubRoutes.some(sub => pathname === `/codesets/${codesetId}${sub}` || pathname.startsWith(`/codesets/${codesetId}${sub}/`))
        }
        // Agent tab is also active for analysis sub-route
        if (tab.href === `/codesets/${codesetId}/agent`) {
            return pathname === tab.href || pathname.startsWith(tab.href + '/') || pathname === `/codesets/${codesetId}/analysis` || pathname.startsWith(`/codesets/${codesetId}/analysis/`)
        }
        return pathname === tab.href || pathname.startsWith(tab.href + '/')
    }

    const { immersive } = useImmersive()

    // In immersive mode, render only children (no breadcrumb/tabs)
    if (immersive) {
        return <div className="flex flex-1 flex-col overflow-hidden">{children}</div>
    }

    // Check if current page is a full-content page (files/graph/space)
    // space 路由也需要 flex-1 + overflow-hidden 的父链，否则 SpaceShell 内
    // 的 aside / section / editor 各自的 overflow 接不上，左右两栏滚动会
    // 一起被页级 scroll 接管或彻底失效。
    const isFullContentPage = pathname.includes('/files') || pathname.includes('/graph') || pathname.includes('/space')

    return (
        <div className={cn('flex flex-col', isFullContentPage ? 'flex-1 overflow-hidden' : 'space-y-0')}>
            {/* Compact header: breadcrumb */}
            <nav className="flex shrink-0 items-center gap-1.5 px-1 pb-2 text-sm text-muted-foreground">
                <Link href="/codesets" className="hover:text-foreground transition-colors">
                    {t('layout.codesets')}
                </Link>
                <ChevronRight className="h-3 w-3" />
                <span className="text-foreground font-medium truncate max-w-[240px]">
                    {project?.name || codesetId.slice(0, 8)}
                </span>
            </nav>

            {/* Tab navigation with icons and bottom border active indicator */}
            <div className="shrink-0 border-b border-border">
                <div className="-mb-px flex gap-0 overflow-x-auto">
                    {tabs.map((tab) => {
                        const Icon = tab.icon
                        const active = isTabActive(tab)
                        return (
                            <Link
                                key={tab.href}
                                href={tab.href}
                                className={cn(
                                    'group flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 py-2 text-sm transition-colors duration-150',
                                    active
                                        ? 'border-foreground font-medium text-foreground'
                                        : 'border-transparent text-muted-foreground hover:border-muted-foreground/40 hover:text-foreground'
                                )}
                            >
                                <Icon className={cn(
                                    'h-3.5 w-3.5 shrink-0',
                                    active ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'
                                )} />
                                {tab.label}
                            </Link>
                        )
                    })}
                </div>
            </div>

            {/* Page content */}
            <div className={isFullContentPage ? 'flex flex-1 flex-col overflow-hidden pt-2' : 'pt-4'}>
                {children}
            </div>
        </div>
    )
}
