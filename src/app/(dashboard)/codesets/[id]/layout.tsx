'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useParams, usePathname, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
    ArrowLeft,
    BookOpenText,
    Code2,
    GitBranch,
    Globe,
    Globe2,
    LayoutDashboard,
    Loader2,
    Lock,
    Library,
    MessageSquare,
} from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useImmersive } from '@/components/layout/immersive-mode'
import { Tag } from '@/components/hf/Tag'
import { AnimatedSegmentedSwitch } from '@/components/codeset-workspace/AnimatedSegmentedSwitch'
import { CodesetChatSidebar } from '@/components/codeset-workspace/CodesetChatSidebar'
import { FilesTopbarControls } from '@/components/codeset-workspace/FilesTopbarControls'
import { ParadigmSoulStrip } from '@/components/paradigms/ParadigmSoulStrip'
import { useCodyPageContextStore } from '@/stores/useCodyPageContextStore'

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
    const [chatOpen, setChatOpen] = useState(false)
    const syncCodyPagePath = useCodyPageContextStore((s) => s.syncPath)

    const { data: project } = useQuery({
        queryKey: ['project', codesetId],
        queryFn: () => api.projects.get(codesetId),
    })

    // 壳顶栏全局进度徽章的数据源：与 page.tsx 同一 queryKey/同一 API 合约，
    // 命中概览页轮询更新的缓存；layout 自身不引入轮询（频率语义不变）。
    const { data: profileCard } = useQuery({
        queryKey: ['space-profile-card', codesetId, locale],
        queryFn: () => api.space.profileCard(codesetId, locale === 'zh' ? 'zh' : 'en'),
        staleTime: 60_000,
    })

    const zh = locale === 'zh'
    const projectName = project?.name || codesetId.slice(0, 8)
    const languageLabel = project?.language || (zh ? '未知语言' : 'Unknown language')
    const visibilityLabel = project?.visibility === 'private'
        ? (zh ? '私有' : 'Private')
        : (zh ? '公开' : 'Public')
    const { immersive } = useImmersive()

    useEffect(() => {
        syncCodyPagePath(pathname)
    }, [pathname, syncCodyPagePath])

    // In immersive mode, render only children (no breadcrumb/tabs)
    if (immersive) {
        return <div className="flex flex-1 flex-col overflow-hidden">{children}</div>
    }

    // Check if current page is a full-content page (files/graph/space)
    // space 路由也需要 flex-1 + overflow-hidden 的父链，否则 SpaceStudioView
    // （StudioShell 只读壳）内的 aside / section / editor 各自的 overflow
    // 接不上，左右两栏滚动会一起被页级 scroll 接管或彻底失效。
    const isFullContentPage = pathname.includes('/files') || pathname.includes('/graph') || pathname.includes('/space')
    const isGraphPage = pathname.includes('/graph')
    const isFilesPage = pathname.includes('/files')
    const isOverviewPage = pathname === `/codesets/${codesetId}`
    const usesIsolatedPaneScroll = isFullContentPage || isOverviewPage

    const compactTabs = [
        { key: 'profile', href: `/codesets/${codesetId}`, label: 'Profile', icon: BookOpenText },
        { key: 'code', href: `/codesets/${codesetId}/files`, label: 'Code', icon: Code2 },
        { key: 'visual', href: `/codesets/${codesetId}/graph`, label: 'Visual', icon: GitBranch },
        { key: 'space', href: `/codesets/${codesetId}/space`, label: 'Space', icon: Library },
        { key: 'chat', label: 'Chat', icon: MessageSquare },
    ]

    const compactActiveKey = (() => {
        if (isOverviewPage) return 'profile'
        if (pathname.includes('/space')) return 'space'
        if (pathname.includes('/files')) return 'code'
        if (pathname.includes('/graph')) return 'visual'
        return 'profile'
    })()
    const graphViewTarget = (() => {
        const rawTarget = searchParams.get('view')
        if (rawTarget === 'map' || rawTarget === 'cards') return rawTarget
        return 'graph'
    })()

    // 顶栏进行中徽章：说明当前进度类型（分析中 / Profile 排队 / Profile 生成中），
    // 终态自动消失；纯缓存驱动，切换 Code/Visual/Space 后仍由 layout 显示。
    const shellProfileStatus = profileCard?.status?.status
    const shellProgressLabel = project?.analysis_status === 'analyzing'
        ? t('projectOverview.progressAnalyzing')
        : shellProfileStatus === 'generating'
            ? t('projectOverview.progressProfileGenerating')
            : shellProfileStatus === 'queued'
                ? t('projectOverview.progressProfileQueued')
                : null
    const graphViewTabs = [
        { key: 'graph', href: `/codesets/${codesetId}/graph`, label: 'Graph', icon: GitBranch, testId: 'graph-view-graph' },
        { key: 'map', href: `/codesets/${codesetId}/graph?view=map`, label: 'Map', icon: Globe2, testId: 'graph-view-map' },
        { key: 'cards', href: `/codesets/${codesetId}/graph?view=cards`, label: 'Card', icon: LayoutDashboard, testId: 'graph-view-cards' },
    ]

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
                    <Link href={`/codesets/${codesetId}`} className="flex min-w-0 shrink items-center gap-2">
                        <span className="truncate text-sm font-semibold text-gray-950">{projectName}</span>
                        <Tag label={languageLabel} variant="language" value={project?.language || languageLabel} className="hidden shrink-0 sm:inline-flex" />
                        <span className="hidden shrink-0 items-center gap-1 rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-500 lg:inline-flex">
                            {project?.visibility === 'private' ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                            {visibilityLabel}
                        </span>
                    </Link>
                    <nav className="ml-2 flex shrink-0 items-center sm:ml-4" aria-label={zh ? '代码集工作区导航' : 'Codeset workspace navigation'}>
                        <AnimatedSegmentedSwitch
                            items={compactTabs}
                            activeKey={chatOpen ? 'chat' : compactActiveKey}
                            ariaLabel={zh ? '代码集主视图切换' : 'Codeset primary view switch'}
                            onChange={(key) => {
                                if (key === 'chat') setChatOpen((current) => !current)
                            }}
                            responsiveLabels
                            variant="topbar"
                        />
                    </nav>
                    <div className="flex min-w-2 flex-1 items-center">
                        {shellProgressLabel ? (
                            <span
                                role="status"
                                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300"
                            >
                                <Loader2 className="h-3 w-3 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                                <span className="truncate">{shellProgressLabel}</span>
                            </span>
                        ) : null}
                    </div>
                    <nav className="flex min-h-8 shrink-0 items-center justify-end" aria-label={isFilesPage ? (zh ? '源码视图工具' : 'Source view tools') : (zh ? '图谱视图切换' : 'Graph view switch')}>
                        {isGraphPage ? (
                            <AnimatedSegmentedSwitch
                                testId="graph-view-switch"
                                items={graphViewTabs}
                                activeKey={graphViewTarget}
                                ariaLabel={zh ? '图谱视图切换' : 'Graph view switch'}
                                showLabels
                                variant="topbar"
                                className="bg-gray-50/90"
                            />
                        ) : isFilesPage ? (
                            <FilesTopbarControls />
                        ) : null}
                    </nav>
                </div>
                <div className="empty:hidden px-3 pb-3 sm:px-4">
                    <ParadigmSoulStrip assetKind="codeset" assetId={codesetId} variant="full" />
                </div>
            </div>

            <div className="flex min-h-0 flex-1 overflow-hidden">
                <div
                    className={cn(
                        'min-w-0 flex-1',
                        usesIsolatedPaneScroll
                            ? 'flex min-h-0 flex-col overflow-hidden'
                            : 'min-h-0 overflow-y-auto px-4 py-4 sm:px-6 lg:px-8',
                    )}
                >
                    {children}
                </div>
                {chatOpen ? (
                    <CodesetChatSidebar
                        projectId={codesetId}
                        projectName={project?.name}
                        onClose={() => setChatOpen(false)}
                    />
                ) : null}
            </div>
        </div>
    )
}
