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
    analysis: { label: '分析', color: 'bg-blue-100 text-blue-700' },
    generation: { label: '生成', color: 'bg-emerald-100 text-emerald-700' },
    exploration: { label: '探索', color: 'bg-violet-100 text-violet-700' },
    custom: { label: '自定义', color: 'bg-gray-100 text-gray-700' },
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
                        <div key={i} className="h-[180px] rounded-xl bg-muted/50 animate-pulse" />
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
            className="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)] hover:-translate-y-1 hover:border-border/90 focus:outline-none focus:ring-2 focus:ring-ring/40"
        >
            {/* Header */}
            <div
                className="relative flex h-[78px] items-start justify-between overflow-hidden bg-slate-950 bg-cover bg-center px-4 py-3 border-b border-border/30"
                style={{ backgroundImage: `url(${cover.src})` }}
            >
                <div className="absolute inset-0 bg-gradient-to-r from-slate-950/45 via-slate-950/10 to-slate-950/35" />
                <div className="relative z-10 flex items-center gap-2">
                    <Badge className={`text-[10px] ${catMeta.color}`}>{catMeta.label}</Badge>
                    <Badge variant="outline" className="border-white/35 bg-white/12 text-[10px] text-white shadow-sm backdrop-blur">
                        {skill.execution_mode === 'freeform' ? '自主式' : '流程式'}
                    </Badge>
                </div>
                {skill.visibility === 'system' && (
                    <span className="relative z-10 inline-flex items-center gap-0.5 rounded-full bg-amber-100/95 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 shadow-sm">
                        <Sparkles className="h-2.5 w-2.5" /> 内置
                    </span>
                )}
            </div>

            {/* Content */}
            <div className="flex flex-1 flex-col p-4">
                <p className="text-sm font-semibold text-foreground">{skill.name}</p>
                <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-muted-foreground">
                    {skill.description || skill.slug}
                </p>
                {projectName && (
                    <div className="mt-2 inline-flex w-fit items-center gap-1 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600">
                        <FolderInput className="h-2.5 w-2.5" /> {projectName}
                    </div>
                )}
                <div className="mt-3 flex items-center gap-2 pt-2 border-t border-border/30 text-[11px] text-muted-foreground">
                    <span>{TARGET_LABELS[skill.target_type] || skill.target_type}</span>
                    <span>·</span>
                    <span>
                        {skill.execution_mode === 'strategy'
                            ? `${steps.length} 步骤`
                            : `${tools.length || '全部'} 工具`}
                    </span>
                    <span>·</span>
                    <span>{skill.output_format === 'artifact' ? '制品输出' : '报告输出'}</span>
                </div>
            </div>
        </div>
    )
}
