'use client'

import Link from 'next/link'
import { useRef } from 'react'
import { useParams, usePathname } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
    ArrowLeft,
    BookOpenText,
    Code2,
    GitBranch,
    Globe,
    Lock,
    MessageSquare,
    Library,
} from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useImmersive } from '@/components/layout/immersive-mode'
import { Tag } from '@/components/hf/Tag'
import { AnimatedSegmentedSwitch } from '@/components/codeset-workspace/AnimatedSegmentedSwitch'
import { useCodyStore } from '@/stores/useCodyStore'

export default function CodesetDetailLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { t, locale } = useI18n()
    const params = useParams()
    const pathname = usePathname()
    const codesetId = params.id as string
    const codyButtonRef = useRef<HTMLButtonElement | null>(null)
    const codyForm = useCodyStore((s) => s.form)
    const summonCody = useCodyStore((s) => s.summon)
    const expandCody = useCodyStore((s) => s.expand)
    const setCodyLaunchAnchor = useCodyStore((s) => s.setLaunchAnchor)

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
    const usesIsolatedPaneScroll = isFullContentPage || isOverviewPage

    const compactTabs = [
        { key: 'profile', href: `/codesets/${codesetId}`, label: 'Profile', icon: BookOpenText },
        { key: 'code', href: `/codesets/${codesetId}/files`, label: 'Code', icon: Code2 },
        { key: 'visual', href: `/codesets/${codesetId}/graph`, label: 'Visual', icon: GitBranch },
        { key: 'space', href: `/codesets/${codesetId}/space`, label: 'Space', icon: Library },
    ]

    const compactActiveKey = (() => {
        if (isOverviewPage) return 'profile'
        if (pathname.includes('/space')) return 'space'
        if (pathname.includes('/files')) return 'code'
        if (pathname.includes('/graph')) return 'visual'
        return 'profile'
    })()
    const codyOpen = codyForm !== 'inline'

    const handleCodyClick = () => {
        const node = codyButtonRef.current
        if (node) {
            const rect = node.getBoundingClientRect()
            setCodyLaunchAnchor({
                left: rect.left + rect.width / 2 - 20,
                top: rect.top + rect.height / 2 - 20,
            })
        }
        if (codyForm === 'inline') {
            summonCody()
        } else if (codyForm === 'bar') {
            expandCody()
        }
    }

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
                    <nav className="ml-auto flex min-w-0 items-center gap-2 overflow-x-auto" aria-label={zh ? '代码集工作区导航' : 'Codeset workspace navigation'}>
                        <AnimatedSegmentedSwitch
                            items={compactTabs}
                            activeKey={compactActiveKey}
                            ariaLabel={zh ? '代码集主视图切换' : 'Codeset primary view switch'}
                            showLabels={false}
                            variant="icon"
                        />
                        <span className="hidden h-5 w-px bg-gray-200 sm:block" />
                        <button
                            ref={codyButtonRef}
                            type="button"
                            onClick={handleCodyClick}
                            aria-pressed={codyOpen}
                            aria-label={zh ? '打开 Cody' : 'Open Cody'}
                            title={zh ? '打开 Cody' : 'Open Cody'}
                            className={cn(
                                'relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-gray-500 shadow-sm transition-colors',
                                codyOpen
                                    ? 'border-gray-950 bg-gray-950 text-white'
                                    : 'border-gray-200 bg-white hover:bg-gray-50 hover:text-gray-950',
                            )}
                        >
                            <MessageSquare className="h-4 w-4" />
                            {codyOpen ? <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400" /> : null}
                        </button>
                    </nav>
                </div>
            </div>

            <div
                className={cn(
                    usesIsolatedPaneScroll
                        ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
                        : 'min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 lg:px-8',
                )}
            >
                {children}
            </div>
        </div>
    )
}
