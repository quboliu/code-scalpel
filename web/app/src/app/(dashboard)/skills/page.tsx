'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Boxes, FolderInput, Search, Sparkles } from 'lucide-react'
import { api, type Skill } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'
import { SkillDetailModal } from '@/components/skills/skill-detail-modal'
import { getSkillCover } from '@/lib/skill-covers'

// 「SKILL集」—— 产品中所有技能的统一卡片入口（task 202605200632-unify-skill-set）。
// 技能 = 可命名、可发现、可复用、可调用的能力单元。

const CATEGORY_LABELS: Record<string, { label: string; color: string }> = {
    analysis: { label: '分析', color: 'border-sky-200/80 bg-sky-50 text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-200' },
    generation: { label: '生成', color: 'border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-200' },
    exploration: { label: '探索', color: 'border-violet-200/80 bg-violet-50 text-violet-700 dark:border-violet-400/30 dark:bg-violet-400/15 dark:text-violet-200' },
    custom: { label: '自定义', color: 'border-slate-200/80 bg-slate-50 text-slate-700 dark:border-slate-400/30 dark:bg-slate-400/15 dark:text-slate-200' },
}

const TARGET_LABELS: Record<string, string> = {
    codeset: '代码集',
    document: '文档',
}

function chipClass(active: boolean): string {
    return `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all ${
        active
            ? 'border-foreground/20 bg-foreground text-background shadow-sm'
            : 'border-border bg-background text-muted-foreground hover:border-foreground/20 hover:bg-muted/50'
    }`
}

export default function SkillsPage() {
    const { t } = useI18n()
    const [search, setSearch] = useState('')
    const [categoryFilter, setCategoryFilter] = useState<string | null>(null)
    const [selectedSkill, setSelectedSkill] = useState<Skill | null>(null)

    const { data, isLoading } = useQuery({
        queryKey: ['skills'],
        queryFn: () => api.agent.listSkills(),
    })

    // 拉取用户的代码集项目，用于把技能的 project_id 映射为可读的项目名。
    const { data: projectsData } = useQuery({
        queryKey: ['projects', 'for-skill-list'],
        queryFn: () => api.projects.list({ page_size: 100 }),
    })
    const projectMap = useMemo(() => {
        const m: Record<string, string> = {}
        for (const p of projectsData?.projects ?? []) m[p.id] = p.name
        return m
    }, [projectsData])

    const allSkills = data?.skills ?? []

    const filtered = useMemo(() => {
        let result = allSkills
        if (categoryFilter) {
            result = result.filter((s) => s.category === categoryFilter)
        }
        if (search.trim()) {
            const q = search.toLowerCase()
            result = result.filter(
                (s) =>
                    s.name.toLowerCase().includes(q) ||
                    (s.description || '').toLowerCase().includes(q) ||
                    s.slug.toLowerCase().includes(q),
            )
        }
        return result
    }, [allSkills, categoryFilter, search])

    const categoryCounts = useMemo(() => {
        const counts: Record<string, number> = {}
        for (const s of allSkills) {
            counts[s.category] = (counts[s.category] || 0) + 1
        }
        return counts
    }, [allSkills])

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-end justify-between">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                    {t('layout.skills')}
                </h1>
                <p className="hidden text-xs text-muted-foreground sm:block">
                    技能是可命名、可复用、可调用的能力单元
                </p>
            </div>

            {/* Filters */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                    <button onClick={() => setCategoryFilter(null)} className={chipClass(categoryFilter === null)}>
                        全部
                        <span className="rounded-full bg-white/20 px-1.5 py-0 text-[10px]">{allSkills.length}</span>
                    </button>
                    {Object.entries(CATEGORY_LABELS).map(([key, { label }]) => {
                        const count = categoryCounts[key] || 0
                        if (count === 0) return null
                        const isActive = categoryFilter === key
                        return (
                            <button
                                key={key}
                                onClick={() => setCategoryFilter(isActive ? null : key)}
                                className={chipClass(isActive)}
                            >
                                {label}
                                <span className={`rounded-full px-1.5 py-0 text-[10px] ${isActive ? 'bg-white/20' : 'bg-muted'}`}>
                                    {count}
                                </span>
                            </button>
                        )
                    })}
                </div>

                <div className="relative flex-1 sm:max-w-xs sm:ml-auto">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                    <input
                        type="text"
                        className="flex h-9 w-full rounded-full border border-input bg-muted/40 pl-9 pr-4 text-[13px] text-foreground placeholder:text-muted-foreground/60 focus:bg-background focus:outline-none focus:ring-2 focus:ring-ring/30 transition-colors"
                        placeholder="搜索技能..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
            </div>

            {/* Grid */}
            {isLoading ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="h-[300px] rounded-lg bg-muted/50 animate-pulse" />
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <Card className="border-dashed">
                    <CardContent className="py-14 text-center">
                        <Boxes className="mx-auto h-10 w-10 text-muted-foreground/40" />
                        <h2 className="mt-3 text-lg font-semibold text-foreground">暂无技能</h2>
                        <p className="mt-1 text-sm text-muted-foreground">技能可在项目的 Agent 工作台中创建</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((skill) => (
                        <SkillCard
                            key={skill.id}
                            skill={skill}
                            projectName={skill.project_id ? projectMap[skill.project_id] : undefined}
                            onClick={() => setSelectedSkill(skill)}
                        />
                    ))}
                </div>
            )}

            {/* 技能详情弹窗 —— key 保证每次打开新技能时重置弹窗内部状态 */}
            {selectedSkill && (
                <SkillDetailModal
                    key={selectedSkill.id}
                    skill={selectedSkill}
                    projectName={selectedSkill.project_id ? projectMap[selectedSkill.project_id] : undefined}
                    onClose={() => setSelectedSkill(null)}
                />
            )}
        </div>
    )
}

function SkillCard({ skill, projectName, onClick }: {
    skill: Skill
    projectName?: string
    onClick: () => void
}) {
    const catMeta = CATEGORY_LABELS[skill.category] || CATEGORY_LABELS.custom
    const steps = (() => {
        try {
            return JSON.parse(skill.steps || '[]') as unknown[]
        } catch {
            return []
        }
    })()
    const tools = (() => {
        try {
            return JSON.parse(skill.allowed_tools || '[]') as unknown[]
        } catch {
            return []
        }
    })()
    const cover = getSkillCover(skill)

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onClick}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } }}
            className="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-lg border border-border/70 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-[0_14px_34px_rgba(15,23,42,0.12)] focus:outline-none focus:ring-2 focus:ring-ring/40 dark:shadow-none dark:hover:shadow-[0_14px_34px_rgba(0,0,0,0.28)]"
        >
            {/* Header */}
            <div
                className="relative aspect-[16/9] overflow-hidden border-b border-border/50 bg-muted/30 bg-cover bg-center"
                style={{ backgroundImage: `url(${cover.src})` }}
            >
                <div className="absolute inset-0 bg-gradient-to-br from-white/20 via-transparent to-white/35 dark:from-slate-950/0 dark:to-slate-950/10" />
                <div className="relative z-10 flex items-start justify-between gap-2 p-3">
                    <div className="flex min-w-0 items-center gap-2">
                        <Badge variant="outline" className={`h-6 rounded-full px-2.5 text-[11px] font-medium shadow-sm ${catMeta.color}`}>
                            {catMeta.label}
                        </Badge>
                        <Badge variant="outline" className="h-6 rounded-full border-slate-200/90 bg-white/85 px-2.5 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur dark:border-slate-700/70 dark:bg-slate-950/70 dark:text-slate-200">
                            {skill.execution_mode === 'freeform' ? '自主式' : '流程式'}
                        </Badge>
                    </div>
                    {skill.visibility === 'system' && (
                        <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-amber-200/90 bg-amber-50/90 px-2.5 text-[11px] font-medium text-amber-800 shadow-sm backdrop-blur dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200">
                            <Sparkles className="h-3 w-3" /> 内置
                        </span>
                    )}
                </div>
            </div>

            {/* Content */}
            <div className="flex flex-1 flex-col p-4">
                <p className="text-[15px] font-semibold leading-tight tracking-tight text-foreground">
                    {skill.name}
                </p>
                <p className="mt-2 line-clamp-2 flex-1 text-[13px] leading-5 text-muted-foreground">
                    {skill.description || skill.slug}
                </p>
                {projectName && (
                    <div className="mt-3 inline-flex w-fit max-w-full items-center gap-1.5 rounded-md border border-indigo-100 bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 dark:border-indigo-400/20 dark:bg-indigo-400/10 dark:text-indigo-200">
                        <FolderInput className="h-3 w-3 shrink-0" />
                        <span className="truncate">{projectName}</span>
                    </div>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border/40 pt-3 text-[11px] font-medium leading-none text-muted-foreground">
                    <span className="rounded-full bg-muted/70 px-2 py-1">{TARGET_LABELS[skill.target_type] || skill.target_type}</span>
                    <span>
                        {skill.execution_mode === 'strategy'
                            ? `${steps.length} 步骤`
                            : `${tools.length || '全部'} 工具`}
                    </span>
                    <span className="text-muted-foreground/40">/</span>
                    <span>{skill.output_format === 'artifact' ? '制品输出' : '报告输出'}</span>
                </div>
            </div>
        </div>
    )
}
