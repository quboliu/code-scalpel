'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams, usePathname, useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, Database, Search } from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export default function GraphDbDetailLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { t, locale } = useI18n()
    const params = useParams()
    const pathname = usePathname()
    const router = useRouter()
    const codesetId = params.codesetId as string
    const [dropdownOpen, setDropdownOpen] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')

    // Fetch current project
    const { data: project } = useQuery({
        queryKey: ['project', codesetId],
        queryFn: () => api.projects.get(codesetId),
    })

    // Fetch all projects for the dropdown
    const { data: projectsData } = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list(),
    })

    const allProjects = projectsData?.projects || []
    const filteredProjects = useMemo(() => {
        if (!searchQuery.trim()) return allProjects
        const lower = searchQuery.toLowerCase()
        return allProjects.filter(p => p.name.toLowerCase().includes(lower) || (p.language || '').toLowerCase().includes(lower))
    }, [allProjects, searchQuery])

    // Determine active tab from pathname
    const activeTab = useMemo(() => {
        if (pathname.includes('/explorer')) return 'explorer'
        if (pathname.includes('/catalog')) return 'catalog'
        if (pathname.includes('/query')) return 'query'
        if (pathname.includes('/qa')) return 'qa'
        if (pathname.includes('/insights')) return 'insights'
        if (pathname.includes('/analysis')) return 'analysis'
        return 'explorer'
    }, [pathname])

    const tabs = [
        { key: 'explorer', label: t('graphDb.explorer') },
        { key: 'catalog', label: t('graphDb.catalog') },
        { key: 'analysis', label: locale === 'zh' ? '代码分析' : 'Analysis' },
        { key: 'query', label: t('graphDb.query') },
        { key: 'qa', label: t('graphDb.qa') },
        { key: 'insights', label: t('graphDb.insights') },
    ]

    const switchCodeset = (newId: string) => {
        setDropdownOpen(false)
        setSearchQuery('')
        router.push(`/graph-db/${newId}/${activeTab}`)
    }

    return (
        <div className="space-y-4">
            {/* Top bar: Logo + Codeset selector + Tabs */}
            <div className="flex items-center gap-4">
                {/* Logo + title */}
                <div className="flex items-center gap-2 shrink-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-foreground text-background">
                        <Database className="h-4 w-4" />
                    </div>
                    <span className="text-sm font-semibold text-foreground hidden sm:inline">{t('layout.graphDb')}</span>
                </div>

                {/* Codeset selector dropdown */}
                <div className="relative">
                    <button
                        type="button"
                        onClick={() => setDropdownOpen(!dropdownOpen)}
                        className="flex items-center gap-2 rounded-lg border bg-background px-3 py-1.5 text-sm transition-colors hover:bg-muted"
                    >
                        <span className="max-w-[200px] truncate text-foreground font-medium">
                            {project?.name || codesetId.slice(0, 8)}
                        </span>
                        <ChevronDown className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform', dropdownOpen && 'rotate-180')} />
                    </button>

                    {dropdownOpen && (
                        <>
                            <div className="fixed inset-0 z-40" onClick={() => { setDropdownOpen(false); setSearchQuery('') }} />
                            <div className="absolute left-0 top-full z-50 mt-1 w-72 rounded-xl border bg-background shadow-lg">
                                {/* Search input */}
                                <div className="p-2 border-b">
                                    <div className="relative">
                                        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                        <input
                                            type="text"
                                            className="h-8 w-full rounded-md border bg-muted/50 pl-8 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
                                            placeholder={locale === 'zh' ? '搜索代码集...' : 'Search codesets...'}
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            autoFocus
                                        />
                                    </div>
                                </div>
                                {/* Project list */}
                                <div className="max-h-[280px] overflow-auto p-1">
                                    {filteredProjects.length === 0 ? (
                                        <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                                            {locale === 'zh' ? '无匹配结果' : 'No results'}
                                        </p>
                                    ) : (
                                        filteredProjects.map((p) => (
                                            <button
                                                key={p.id}
                                                type="button"
                                                onClick={() => switchCodeset(p.id)}
                                                className={cn(
                                                    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                                                    p.id === codesetId ? 'bg-foreground/[0.06] font-medium text-foreground' : 'text-foreground hover:bg-muted'
                                                )}
                                            >
                                                <Database className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate">{p.name}</p>
                                                    <p className="text-[10px] text-muted-foreground">{p.language || '—'}</p>
                                                </div>
                                                {p.id === codesetId && <span className="h-1.5 w-1.5 rounded-full bg-foreground shrink-0" />}
                                            </button>
                                        ))
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Tabs */}
                <div className="flex gap-0.5 overflow-x-auto rounded-lg bg-muted/50 p-0.5 ml-auto">
                    {tabs.map((tab) => (
                        <Link
                            key={tab.key}
                            href={`/graph-db/${codesetId}/${tab.key}`}
                            className={cn(
                                'whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-all duration-150',
                                activeTab === tab.key
                                    ? 'bg-background text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            {tab.label}
                        </Link>
                    ))}
                </div>
            </div>

            {/* Content */}
            {children}
        </div>
    )
}
