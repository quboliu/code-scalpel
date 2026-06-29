'use client'

import Link from 'next/link'
import { useParams, usePathname, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
    ArrowLeft,
    Bot,
    BookOpenText,
    CalendarClock,
    ChevronRight,
    Code2,
    LayoutDashboard,
    GitBranch,
    FolderOpen,
    Globe,
    Lock,
    MessageSquare,
    Flame,
    Library,
    UploadCloud,
} from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn, formatDate } from '@/lib/utils'
import { useImmersive } from '@/components/layout/immersive-mode'
import { Button } from '@/components/ui/button'
import { Tag } from '@/components/hf/Tag'

export default function CodesetDetailLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { t, locale } = useI18n()
    const params = useParams()
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const codesetId = params.id as string

    const { data: project } = useQuery({
        queryKey: ['project', codesetId],
        queryFn: () => api.projects.get(codesetId),
    })

    const zh = locale === 'zh'
    const projectName = project?.name || codesetId.slice(0, 8)
    const languageLabel = project?.language || (zh ? '未知语言' : 'Unknown language')
    const visibilityLabel = project?.visibility === 'private'
        ? (zh ? '私有' : 'Private')
        : (zh ? '公开' : 'Public')
    const sourceLabel = project?.source_type === 'git_url'
        ? (zh ? 'Git 仓库' : 'Git repository')
        : project?.source_type === 'zip_upload'
            ? (zh ? 'ZIP 上传' : 'ZIP upload')
            : (zh ? '来源未知' : 'Unknown source')
    const updatedLabel = project?.updated_at
        ? formatDate(project.updated_at, locale)
        : (zh ? '暂无更新时间' : 'No update time')

    // task 202605201047: 「上传」不再作为独立标签页，上传能力收进概览页弹窗。
    const tabs = [
        { href: `/codesets/${codesetId}`, label: t('layout.overview'), exact: true, icon: LayoutDashboard },
        { href: `/codesets/${codesetId}/graph`, label: t('layout.graph'), icon: GitBranch },
        { href: `/codesets/${codesetId}/files`, label: t('layout.files'), icon: FolderOpen },
        { href: `/codesets/${codesetId}/space`, label: t('layout.space'), icon: Library },
        { href: `/codesets/${codesetId}/lexicon`, label: locale === 'zh' ? '术语册' : 'Lexicon', icon: BookOpenText },
        { href: `/codesets/${codesetId}/files?qa=1`, label: t('layout.qa'), icon: MessageSquare },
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
    const isOverviewPage = pathname === `/codesets/${codesetId}`
    const isCompactContentPage = isFullContentPage || isOverviewPage

    const compactTabs = [
        { key: 'profile', href: `/codesets/${codesetId}`, label: zh ? '画像' : 'Profile', icon: BookOpenText },
        { key: 'source', href: `/codesets/${codesetId}/space`, label: zh ? '源码' : 'Source', icon: Library },
        { key: 'code', href: `/codesets/${codesetId}/files`, label: zh ? '代码' : 'Code', icon: FolderOpen },
        { key: 'graph', href: `/codesets/${codesetId}/files?mode=analysis`, label: 'graph', icon: GitBranch },
        { key: 'map', href: `/codesets/${codesetId}/graph`, label: 'map', icon: Globe },
        { key: 'card', href: `/codesets/${codesetId}/graph?view=cards`, label: 'card', icon: LayoutDashboard },
        { key: 'qa', href: `/codesets/${codesetId}/files?qa=1`, label: 'QA', icon: MessageSquare },
    ]

    const compactActiveKey = (() => {
        if (isOverviewPage) return 'profile'
        if (pathname.includes('/space')) return 'source'
        if (pathname.includes('/files')) return searchParams.get('qa') === '1' ? 'qa' : searchParams.get('mode') === 'analysis' ? 'graph' : 'code'
        if (pathname.includes('/graph')) return searchParams.get('view') === 'cards' ? 'card' : 'map'
        if (pathname.includes('/qa')) return 'qa'
        return ''
    })()

    if (isCompactContentPage) {
        return (
            <div className="flex min-h-0 flex-1 flex-col bg-white">
                <div className="shrink-0 border-b border-gray-100 bg-white">
                    <div className="flex h-12 min-w-0 items-center gap-2 px-3 sm:px-4">
                        <Link
                            href="/codesets"
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
                            aria-label={t('layout.codesets')}
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Link>
                        <Link href={`/codesets/${codesetId}`} className="flex min-w-0 items-center gap-2">
                            <span className="truncate text-sm font-semibold text-gray-950">{projectName}</span>
                            <Tag label={languageLabel} variant="language" value={project?.language || languageLabel} className="hidden shrink-0 sm:inline-flex" />
                            <span className="hidden shrink-0 items-center gap-1 rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-500 lg:inline-flex">
                                {project?.visibility === 'private' ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                                {visibilityLabel}
                            </span>
                        </Link>
                        <nav className="ml-auto flex min-w-0 items-center gap-1 overflow-x-auto" aria-label={zh ? '代码集工作区导航' : 'Codeset workspace navigation'}>
                            {compactTabs.map((tab) => {
                                const Icon = tab.icon
                                const active = compactActiveKey === tab.key
                                return (
                                    <Link
                                        key={tab.key}
                                        href={tab.href}
                                        aria-current={active ? 'page' : undefined}
                                        className={cn(
                                            'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors',
                                            active
                                                ? 'bg-black text-white shadow-sm'
                                                : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900',
                                        )}
                                    >
                                        <Icon className="h-3.5 w-3.5" />
                                        <span>{tab.label}</span>
                                    </Link>
                                )
                            })}
                        </nav>
                    </div>
                </div>

                <div className={isFullContentPage ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'min-h-0 flex-1 overflow-y-auto'}>
                    {children}
                </div>
            </div>
        )
    }

    return (
        <div className={cn('flex min-h-0 flex-col bg-white', isFullContentPage ? 'flex-1 overflow-hidden' : 'space-y-0')}>
            <div className="shrink-0 border-b border-black/[0.06] bg-white">
                <div className="mx-auto w-full max-w-7xl px-4 pt-3 sm:px-6 lg:px-8">
                    <nav className="flex items-center gap-1.5 text-sm text-neutral-500" aria-label={zh ? '面包屑' : 'Breadcrumb'}>
                        <Link href="/codesets" className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors hover:bg-neutral-100 hover:text-neutral-950">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            {t('layout.codesets')}
                        </Link>
                        <ChevronRight className="h-3.5 w-3.5 text-neutral-300" />
                        <span className="max-w-[260px] truncate font-medium text-neutral-900">
                            {projectName}
                        </span>
                    </nav>

                    <header className="flex flex-col gap-4 py-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 space-y-3">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                                <h1 className="truncate text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl">
                                    {projectName}
                                </h1>
                                <Tag label={languageLabel} variant="language" value={project?.language || languageLabel} />
                                <span className="inline-flex h-5 items-center gap-1.5 rounded-full border border-black/[0.06] bg-neutral-50 px-2 text-[11px] font-medium leading-none text-neutral-600">
                                    {project?.visibility === 'private' ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                                    {visibilityLabel}
                                </span>
                            </div>
                            <p className="max-w-3xl text-sm leading-6 text-neutral-500">
                                {project?.description || (zh ? '暂无描述。' : 'No description provided.')}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-500">
                                <span className="inline-flex items-center gap-1.5">
                                    <UploadCloud className="h-3.5 w-3.5 text-neutral-400" />
                                    {sourceLabel}
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <CalendarClock className="h-3.5 w-3.5 text-neutral-400" />
                                    {updatedLabel}
                                </span>
                                <span className="inline-flex min-w-0 items-center gap-1.5">
                                    <Code2 className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                                    <span className="truncate font-mono">{codesetId.slice(0, 12)}</span>
                                </span>
                            </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <Button asChild size="sm" className="gap-1.5 rounded-full px-3.5">
                                <Link href={`/codesets/${codesetId}/graph`}>
                                    <GitBranch className="h-3.5 w-3.5" />
                                    {t('layout.graph')}
                                </Link>
                            </Button>
                            <Button asChild size="sm" variant="outline" className="gap-1.5 rounded-full border-black/[0.08] bg-white px-3.5 hover:bg-neutral-50">
                                <Link href={`/codesets/${codesetId}/files`}>
                                    <FolderOpen className="h-3.5 w-3.5" />
                                    {t('layout.files')}
                                </Link>
                            </Button>
                        </div>
                    </header>
                </div>

                <nav className="mx-auto w-full max-w-7xl overflow-x-auto px-4 pb-3 sm:px-6 lg:px-8" aria-label={zh ? '代码集标签页' : 'Codeset tabs'}>
                    <div className="flex min-w-max items-center gap-1 text-sm">
                        {tabs.map((tab) => {
                            const Icon = tab.icon
                            const active = isTabActive(tab)
                            return (
                                <Link
                                    key={tab.href}
                                    href={tab.href}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        'group inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors',
                                        active
                                            ? 'bg-black text-white shadow-sm'
                                            : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900'
                                    )}
                                >
                                    <Icon className="h-3.5 w-3.5 shrink-0" />
                                    {tab.label}
                                </Link>
                            )
                        })}
                    </div>
                </nav>
            </div>

            {/* Page content */}
            <div className={isFullContentPage ? 'flex flex-1 flex-col overflow-hidden px-2 pt-3 sm:px-4' : 'mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6 lg:px-8'}>
                {children}
            </div>
        </div>
    )
}
