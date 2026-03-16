'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { FolderOpen, Globe, Heart, Lock, Plus, Search } from 'lucide-react'
import { api, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

/**
 * HuggingFace Spaces 风格渐变色板 —— 每张卡片分配一条顶部渐变色条。
 * 基于项目索引循环使用，视觉上让页面丰富多彩。
 */
const CARD_GRADIENTS = [
    'from-purple-500 via-pink-500 to-red-400',
    'from-blue-500 via-cyan-400 to-teal-400',
    'from-amber-400 via-orange-500 to-red-500',
    'from-green-400 via-emerald-500 to-teal-500',
    'from-indigo-500 via-purple-500 to-pink-400',
    'from-rose-400 via-fuchsia-500 to-purple-500',
    'from-sky-400 via-blue-500 to-indigo-500',
    'from-yellow-400 via-amber-500 to-orange-500',
    'from-teal-400 via-cyan-500 to-blue-500',
    'from-pink-400 via-rose-400 to-orange-300',
]

/**
 * 语言对应的 emoji 图标，给卡片增加识别度。
 */
function langEmoji(lang: string | undefined): string {
    if (!lang) return '📦'
    switch (lang.toLowerCase()) {
        case 'go': return '🐹'
        case 'java': return '☕'
        case 'rust': return '🦀'
        case 'python': return '🐍'
        case 'javascript':
        case 'typescript': return '⚡'
        case 'c':
        case 'c++':
        case 'cpp': return '⚙️'
        default: return '📦'
    }
}

export default function ProjectsPage() {
    const { t, locale } = useI18n()
    const [query, setQuery] = useState('')

    const { data, isLoading, error } = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list(),
    })

    const projects = data?.projects || []

    const filteredProjects = useMemo(() => {
        if (!query.trim()) return projects
        const lower = query.toLowerCase()
        return projects.filter((project) =>
            [project.name, project.description || '', project.language || '']
                .join(' ')
                .toLowerCase()
                .includes(lower)
        )
    }, [projects, query])

    const stats = useMemo(() => {
        const total = projects.length
        const publicCount = projects.filter((item) => item.visibility === 'public').length
        const privateCount = total - publicCount
        const languageSet = new Set(projects.map((item) => item.language).filter(Boolean))
        return {
            total,
            publicCount,
            privateCount,
            languages: languageSet.size,
        }
    }, [projects])

    if (isLoading) {
        return (
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <Skeleton className="h-9 w-48" />
                    <Skeleton className="h-9 w-32" />
                </div>
                <Skeleton className="h-10 w-full rounded-full" />
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} className="h-[180px] rounded-xl" />
                    ))}
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive">
                {t('projects.failedToLoad')}
            </div>
        )
    }

    return (
        <div className="space-y-5">
            {/* ── Header ── */}
            <div className="flex items-center justify-between">
                <div className="flex items-baseline gap-4">
                    <h1 className="text-[28px] font-extrabold tracking-tight text-foreground">
                        {t('projects.title')}
                    </h1>
                    <span className="hidden text-sm text-muted-foreground sm:inline">
                        {t('projects.subtitle')}
                    </span>
                </div>
                <Link href="/codesets/new">
                    <Button size="sm" className="gap-1.5 rounded-lg text-[13px] font-semibold shadow-sm">
                        <Plus className="h-3.5 w-3.5" />
                        {t('layout.newProject')}
                    </Button>
                </Link>
            </div>

            {/* ── Stats + Search ── */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex items-center gap-3 text-[13px]">
                    {[
                        { label: t('projects.stats.total'), value: stats.total },
                        { label: t('projects.stats.private'), value: stats.privateCount },
                        { label: t('projects.stats.public'), value: stats.publicCount },
                        { label: t('projects.stats.languages'), value: stats.languages },
                    ].map((item, i) => (
                        <span key={item.label} className="flex items-center gap-1.5">
                            {i > 0 && <span className="text-border">·</span>}
                            <span className="font-bold text-foreground">{item.value}</span>
                            <span className="text-muted-foreground">{item.label}</span>
                        </span>
                    ))}
                </div>

                <div className="relative flex-1 sm:max-w-sm sm:ml-auto">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                    <input
                        type="text"
                        className="flex h-9 w-full rounded-full border border-input bg-muted/40 pl-9 pr-4 text-[13px] text-foreground placeholder:text-muted-foreground/60 focus:bg-background focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring/40 transition-colors"
                        placeholder={t('projects.searchPlaceholder')}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                </div>
            </div>

            <div className="border-t border-border/60" />

            {/* ── Cards Grid ── */}
            {filteredProjects.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 py-16">
                    <FolderOpen className="h-10 w-10 text-muted-foreground/40" />
                    <h2 className="mt-4 text-base font-semibold text-foreground">
                        {t('projects.emptyMatched')}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {projects.length === 0 ? t('projects.emptyCreate') : t('projects.emptyAdjust')}
                    </p>
                    {projects.length === 0 && (
                        <Link href="/codesets/new" className="mt-5">
                            <Button size="sm" className="gap-1.5 rounded-lg">
                                <Plus className="h-3.5 w-3.5" />
                                {t('projects.createProject')}
                            </Button>
                        </Link>
                    )}
                </div>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredProjects.map((project: Project, index: number) => (
                        <Link key={project.id} href={`/codesets/${project.id}`}>
                            <div className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)] hover:-translate-y-1 hover:border-border/90">
                                {/* ★ 顶部渐变色条 — HuggingFace 标志性设计 */}
                                <div className={`h-1.5 w-full bg-gradient-to-r ${CARD_GRADIENTS[index % CARD_GRADIENTS.length]}`} />

                                <div className="flex flex-1 flex-col p-4">
                                    {/* 标题行：emoji + name + 可见性图标 */}
                                    <div className="flex items-start gap-2">
                                        <span className="text-lg leading-none mt-0.5">{langEmoji(project.language)}</span>
                                        <div className="min-w-0 flex-1">
                                            <h3 className="truncate text-[15px] font-semibold text-foreground group-hover:text-primary transition-colors">
                                                {project.name}
                                            </h3>
                                        </div>
                                        <span className="mt-0.5 flex-shrink-0">
                                            {project.visibility === 'private' ? (
                                                <Lock className="h-3.5 w-3.5 text-muted-foreground/40" />
                                            ) : (
                                                <Globe className="h-3.5 w-3.5 text-muted-foreground/40" />
                                            )}
                                        </span>
                                    </div>

                                    {/* 描述 */}
                                    <p className="mt-2 line-clamp-2 flex-1 text-[13px] leading-relaxed text-muted-foreground">
                                        {project.description || t('common.noDescription')}
                                    </p>

                                    {/* 底部元信息 */}
                                    <div className="mt-4 flex items-center gap-2 pt-3 border-t border-border/30">
                                        {/* 语言标签 — 带色点 */}
                                        <Badge variant="secondary" className="gap-1 text-[11px] px-2 py-0.5 font-medium">
                                            <span className={`inline-block h-2 w-2 rounded-full bg-gradient-to-r ${CARD_GRADIENTS[index % CARD_GRADIENTS.length]}`} />
                                            {project.language || t('common.notAvailable')}
                                        </Badge>
                                        <Badge variant="outline" className="text-[11px] px-2 py-0.5 font-normal">
                                            {project.visibility === 'private' ? t('newProject.private') : t('newProject.public')}
                                        </Badge>

                                        {/* 时间 — 推到右边 */}
                                        <span className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground/50">
                                            <Heart className="h-3 w-3" />
                                            {t('projects.updated', { date: formatDate(project.updated_at, locale) })}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    )
}
