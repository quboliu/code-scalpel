'use client'

import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Boxes, Check, ChevronDown, FolderInput, LayoutGrid, List, Search, Sparkles } from 'lucide-react'
import { api, type Skill } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { SkillDetailModal } from '@/components/skills/skill-detail-modal'
import { coverGradient, tagColor } from '@/lib/tag-color'
import { cn } from '@/lib/utils'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { CATEGORY_LABELS, getCategoryIcon, pickSkillAnchor } from './_components/skill-visual'

// 「SKILL集」—— 产品中所有技能的统一卡片入口。
// Task 202605240737-skills-module-redesign 重设计：与 doc-collections 统一视觉语言。
// - cover 改用 coverGradient + lucide icon（删除 8 张静态 SVG 的 hash 分配）
// - badge 收缩为只剩 category，其他下沉到 meta 行
// - 内置技能右上角 ✨ 角标
// - toolbar sticky；零数据 chip 半透常驻不再隐藏
// - List 模式无 cover，40px 渐变色块 + icon

const TARGET_LABELS: Record<string, string> = {
    codeset: '代码集',
    document: '文档',
}

const OUTPUT_LABELS: Record<string, string> = {
    artifact: '制品',
    markdown_report: '报告',
}

type LegacySkillLayoutMode = 'grid-3' | 'grid-4' | 'grid-5' | 'list'
type SkillLayoutMode = 'grid' | 'list'
type SkillGridColumns = 3 | 4 | 5
type SkillCardLayout = 'grid' | 'list'

const SKILL_LAYOUT_STORAGE_KEY = 'skills.layoutPreference.v2'
const LEGACY_SKILL_LAYOUT_STORAGE_KEY = 'skills.layoutMode.v1'
const DEFAULT_LAYOUT_MODE: SkillLayoutMode = 'grid'
const DEFAULT_GRID_COLUMNS: SkillGridColumns = 3
const SKILL_GRID_COLUMN_OPTIONS: SkillGridColumns[] = [3, 4, 5]

function chipClass(active: boolean, disabled: boolean): string {
    return cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all',
        active && 'border-foreground/20 bg-foreground text-background shadow-sm',
        !active && !disabled && 'border-border bg-background text-muted-foreground hover:border-foreground/20 hover:bg-muted/50',
        !active && disabled && 'border-border/40 bg-background/50 text-muted-foreground/40 cursor-not-allowed',
    )
}

function isLegacySkillLayoutMode(value: string | null): value is LegacySkillLayoutMode {
    return value === 'grid-3' || value === 'grid-4' || value === 'grid-5' || value === 'list'
}

function isSkillGridColumns(value: unknown): value is SkillGridColumns {
    return value === 3 || value === 4 || value === 5
}

function parseLegacyLayoutPreference(value: string | null): { mode: SkillLayoutMode; columns: SkillGridColumns } | null {
    if (!isLegacySkillLayoutMode(value)) return null
    if (value === 'list') return { mode: 'list', columns: DEFAULT_GRID_COLUMNS }
    const columns = Number(value.replace('grid-', ''))
    return isSkillGridColumns(columns) ? { mode: 'grid', columns } : null
}

function parseLayoutPreference(value: string | null): { mode: SkillLayoutMode; columns: SkillGridColumns } | null {
    if (!value) return null
    const legacy = parseLegacyLayoutPreference(value)
    if (legacy) return legacy
    try {
        const parsed = JSON.parse(value) as { mode?: unknown; columns?: unknown }
        const mode = parsed.mode === 'list' ? 'list' : parsed.mode === 'grid' ? 'grid' : null
        const numericColumns = typeof parsed.columns === 'string' ? Number(parsed.columns) : parsed.columns
        if (mode && isSkillGridColumns(numericColumns)) {
            return { mode, columns: numericColumns }
        }
    } catch {
        return null
    }
    return null
}

function getSkillGridClass(columns: SkillGridColumns): string {
    if (columns === 4) return 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
    if (columns === 5) return 'grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
    return 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'
}

function layoutButtonClass(active: boolean): string {
    return cn(
        'inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-ring/35',
        active
            ? 'bg-foreground text-background shadow-sm'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
    )
}

export default function SkillsPage() {
    const { t } = useI18n()
    const [search, setSearch] = useState('')
    const [categoryFilter, setCategoryFilter] = useState<string | null>(null)
    const [selectedSkill, setSelectedSkill] = useState<Skill | null>(null)
    const [layoutMode, setLayoutMode] = useState<SkillLayoutMode>(DEFAULT_LAYOUT_MODE)
    const [gridColumns, setGridColumns] = useState<SkillGridColumns>(DEFAULT_GRID_COLUMNS)

    useEffect(() => {
        try {
            const saved = window.localStorage.getItem(SKILL_LAYOUT_STORAGE_KEY)
            const preference = parseLayoutPreference(saved)
                ?? parseLegacyLayoutPreference(window.localStorage.getItem(LEGACY_SKILL_LAYOUT_STORAGE_KEY))
            if (preference) {
                setLayoutMode(preference.mode)
                setGridColumns(preference.columns)
            }
        } catch {
            setLayoutMode(DEFAULT_LAYOUT_MODE)
            setGridColumns(DEFAULT_GRID_COLUMNS)
        }
    }, [])

    const { data, isLoading } = useQuery({
        queryKey: ['skills'],
        queryFn: () => api.agent.listSkills(),
    })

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
        for (const s of allSkills) counts[s.category] = (counts[s.category] || 0) + 1
        return counts
    }, [allSkills])

    const writeLayoutPreference = (mode: SkillLayoutMode, columns: SkillGridColumns) => {
        try {
            window.localStorage.setItem(SKILL_LAYOUT_STORAGE_KEY, JSON.stringify({ mode, columns }))
        } catch {
            // 视图偏好不应阻断技能列表本身。
        }
    }

    const setPreferredLayoutMode = (next: SkillLayoutMode) => {
        setLayoutMode(next)
        writeLayoutPreference(next, gridColumns)
    }

    const setPreferredGridColumns = (next: SkillGridColumns) => {
        setGridColumns(next)
        setLayoutMode('grid')
        writeLayoutPreference('grid', next)
    }

    const isListLayout = layoutMode === 'list'

    return (
        <div className="space-y-4">
            {/* Header */}
            <div className="flex items-end justify-between">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                    {t('layout.skills')}
                </h1>
                <p className="hidden text-xs text-muted-foreground sm:block">
                    技能是可命名、可复用、可调用的能力单元
                </p>
            </div>

            {/* Sticky filter bar —— 与 doc-collections 同款 */}
            <div className="sticky top-0 z-20 -mx-6 border-b border-border/40 bg-background/85 px-6 py-3 backdrop-blur-md">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                        <button onClick={() => setCategoryFilter(null)} className={chipClass(categoryFilter === null, false)}>
                            全部
                            <span className={cn('rounded-full px-1.5 py-0 text-[10px]', categoryFilter === null ? 'bg-white/20' : 'bg-muted')}>
                                {allSkills.length}
                            </span>
                        </button>
                        {/* 所有 category 候选都展示；零数据者半透禁用，让用户看到 schema 全貌 */}
                        {Object.entries(CATEGORY_LABELS).map(([key, { label }]) => {
                            const count = categoryCounts[key] || 0
                            const isActive = categoryFilter === key
                            const isDisabled = count === 0
                            return (
                                <button
                                    key={key}
                                    onClick={() => !isDisabled && setCategoryFilter(isActive ? null : key)}
                                    disabled={isDisabled}
                                    aria-disabled={isDisabled}
                                    className={chipClass(isActive, isDisabled)}
                                >
                                    {label}
                                    <span className={cn('rounded-full px-1.5 py-0 text-[10px]', isActive ? 'bg-white/20' : 'bg-muted')}>
                                        {count}
                                    </span>
                                </button>
                            )
                        })}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:ml-auto">
                        <div
                            className="inline-flex w-fit items-center rounded-full border border-border bg-background p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                            aria-label="技能排列方式"
                        >
                            <button
                                type="button"
                                title={`网格：每行 ${gridColumns} 个`}
                                aria-pressed={!isListLayout}
                                onClick={() => setPreferredLayoutMode('grid')}
                                className={layoutButtonClass(!isListLayout)}
                            >
                                <LayoutGrid className="h-3.5 w-3.5" />
                                <span>网格</span>
                            </button>

                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        aria-label="选择网格列数"
                                        className={cn(
                                            'inline-flex h-8 items-center justify-center gap-1 rounded-full px-2.5 text-[12px] font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-ring/35',
                                            !isListLayout
                                                ? 'bg-muted text-foreground hover:bg-muted/80'
                                                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                                        )}
                                    >
                                        <span>{gridColumns}列</span>
                                        <ChevronDown className="h-3.5 w-3.5" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="min-w-[112px]">
                                    {SKILL_GRID_COLUMN_OPTIONS.map((columns) => {
                                        const active = gridColumns === columns
                                        return (
                                            <DropdownMenuItem
                                                key={columns}
                                                onSelect={() => setPreferredGridColumns(columns)}
                                                aria-current={active ? 'true' : undefined}
                                                data-selected={active ? 'true' : undefined}
                                                className={cn(
                                                    'flex cursor-pointer items-center justify-between gap-3 text-[13px] data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground',
                                                )}
                                            >
                                                <span>{columns} 列</span>
                                                <Check className={cn('h-3.5 w-3.5', active ? 'opacity-100' : 'opacity-0')} />
                                            </DropdownMenuItem>
                                        )
                                    })}
                                </DropdownMenuContent>
                            </DropdownMenu>

                            <button
                                type="button"
                                title="列表：每行一张卡"
                                aria-pressed={isListLayout}
                                onClick={() => setPreferredLayoutMode('list')}
                                className={layoutButtonClass(isListLayout)}
                            >
                                <List className="h-3.5 w-3.5" />
                                <span>列表</span>
                            </button>
                        </div>

                        <div className="relative flex-1 sm:w-72">
                            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                            <input
                                type="text"
                                aria-label="搜索技能"
                                className="flex h-9 w-full rounded-full border border-input bg-muted/40 pl-9 pr-4 text-[13px] text-foreground placeholder:text-muted-foreground/60 transition-colors focus:bg-background focus:outline-none focus:ring-2 focus:ring-ring/30"
                                placeholder="搜索技能..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Skills */}
            {isLoading ? (
                <div className={isListLayout ? 'mx-auto flex max-w-3xl flex-col gap-2' : getSkillGridClass(gridColumns)}>
                    {Array.from({ length: 6 }).map((_, i) => (
                        <div
                            key={i}
                            className={cn(
                                'animate-pulse rounded-xl bg-muted/50',
                                isListLayout ? 'h-[72px]' : 'h-[280px]',
                            )}
                        />
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-card py-14 text-center">
                    <Boxes className="mx-auto h-10 w-10 text-muted-foreground/40" />
                    <h2 className="mt-3 text-lg font-semibold text-foreground">暂无技能</h2>
                    <p className="mt-1 text-sm text-muted-foreground">技能可在项目的 Agent 工作台中创建</p>
                </div>
            ) : (
                <div className={isListLayout ? 'mx-auto flex max-w-3xl flex-col gap-2' : getSkillGridClass(gridColumns)}>
                    {filtered.map((skill) => (
                        <SkillCard
                            key={skill.id}
                            skill={skill}
                            projectName={skill.project_id ? projectMap[skill.project_id] : undefined}
                            layout={isListLayout ? 'list' : 'grid'}
                            onClick={() => setSelectedSkill(skill)}
                        />
                    ))}
                </div>
            )}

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

// ---------- SkillCard ----------
// 视觉锚点决策：cover 永远用 lucide icon（先 category 默认）+ coverGradient 渐变铺底。
// skill.icon (emoji) 不在 cover 里用，因为视觉一致性优先于个性表达。

function SkillCard({ skill, projectName, layout, onClick }: {
    skill: Skill
    projectName?: string
    layout: SkillCardLayout
    onClick: () => void
}) {
    const grad = useMemo(() => coverGradient(skill.slug || skill.id), [skill.slug, skill.id])
    // 视觉锚点：skill.icon (emoji) 优先；否则 category 默认 lucide icon。
    const anchor = useMemo(() => pickSkillAnchor(skill, false), [skill])
    const Icon = getCategoryIcon(skill.category)
    const catLabel = CATEGORY_LABELS[skill.category]?.label || skill.category
    const catTagColor = useMemo(() => tagColor(skill.category), [skill.category])
    const isSystem = skill.visibility === 'system'

    const steps = useMemo(() => {
        try {
            const parsed = JSON.parse(skill.steps || '[]') as unknown
            return Array.isArray(parsed) ? parsed : []
        } catch { return [] }
    }, [skill.steps])
    const tools = useMemo(() => {
        try {
            const parsed = JSON.parse(skill.allowed_tools || '[]') as unknown
            return Array.isArray(parsed) ? parsed : []
        } catch { return [] }
    }, [skill.allowed_tools])

    const modeDesc = skill.execution_mode === 'strategy'
        ? `策略 · ${steps.length} 步`
        : `自主 · ${tools.length || '全部'} 工具`

    const categoryPill = (
        <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
            style={{
                backgroundColor: catTagColor.bg,
                color: catTagColor.fg,
                border: `1px solid ${catTagColor.border}`,
            }}
        >
            <Icon className="h-3 w-3" />
            {catLabel}
        </span>
    )

    // 注意：systemBadge 必须放在 aria-hidden cover 容器之外，否则辅助技术读不到。
    const systemBadge = isSystem ? (
        <span
            className="pointer-events-none absolute right-2 top-2 z-10 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-amber-500 shadow-sm backdrop-blur-sm dark:bg-slate-900/70 dark:text-amber-300"
            title="内置技能 · 可复制到项目并自定义"
            aria-label="内置技能"
        >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">内置</span>
        </span>
    ) : null

    const metaRow = (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
            <span>{modeDesc}</span>
            <span className="text-muted-foreground/40">·</span>
            <span>{TARGET_LABELS[skill.target_type] || skill.target_type}</span>
            <span className="text-muted-foreground/40">·</span>
            <span>{OUTPUT_LABELS[skill.output_format] || skill.output_format}</span>
        </div>
    )

    const projectChip = projectName ? (
        <span className="inline-flex items-center gap-1 rounded-md border border-indigo-100 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-400/20 dark:bg-indigo-400/10 dark:text-indigo-200">
            <FolderInput className="h-3 w-3" />
            <span className="max-w-[10ch] truncate">{projectName}</span>
        </span>
    ) : null

    if (layout === 'list') {
        return (
            <article
                role="button"
                tabIndex={0}
                onClick={onClick}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } }}
                className="group relative flex cursor-pointer items-center gap-3 overflow-hidden rounded-xl border border-border/60 bg-card p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-border/90 hover:shadow-[0_6px_18px_rgba(15,23,42,0.08)] focus:outline-none focus:ring-2 focus:ring-ring/40 dark:shadow-none dark:hover:shadow-[0_6px_18px_rgba(0,0,0,0.25)]"
            >
                {/* 40px 渐变方块 + 锚点 —— 与 doc-collections list 同构。
                    decorative 容器 aria-hidden；锚点（emoji/icon）内部不再单独标 hidden 以保留语义。 */}
                <div
                    className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/30"
                    style={{
                        background: `linear-gradient(${grad.angle}deg, ${grad.from} 0%, ${grad.to} 100%)`,
                    }}
                    aria-hidden="true"
                >
                    {anchor.kind === 'emoji' ? (
                        <span className="select-none text-[20px] leading-none drop-shadow-sm">{anchor.value}</span>
                    ) : anchor.kind === 'letter' ? (
                        <span className="select-none text-base font-bold text-foreground/70 drop-shadow-sm">{anchor.value}</span>
                    ) : (
                        <anchor.Icon className="h-5 w-5 text-foreground/70 drop-shadow-sm" />
                    )}
                </div>

                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <h3 className="truncate text-[14px] font-semibold leading-tight text-foreground">
                            {skill.name}
                        </h3>
                        {categoryPill}
                        {isSystem && (
                            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-300" aria-label="内置技能" />
                        )}
                    </div>
                    {skill.description && (
                        <p className="line-clamp-1 text-[12px] text-muted-foreground">
                            {skill.description}
                        </p>
                    )}
                    {/* 窄屏：meta + project chip 在描述下方换行可见；不再 hidden */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:hidden">
                        {metaRow}
                        {projectChip}
                    </div>
                </div>

                {/* 宽屏：meta + project 右侧对齐 */}
                <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                    {metaRow}
                    {projectChip}
                </div>
            </article>
        )
    }

    // grid
    return (
        <article
            role="button"
            tabIndex={0}
            onClick={onClick}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } }}
            className="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-1 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)] focus:outline-none focus:ring-2 focus:ring-ring/40"
        >
            {/* systemBadge 提到 article 直接子级（z-10 浮在 cover 之上），不在 aria-hidden 内 */}
            {systemBadge}
            {/* Hero —— coverGradient + 大号锚点；纯装饰，aria-hidden 在容器上 */}
            <div
                className="relative flex h-[112px] items-center justify-center border-b border-border/30"
                style={{
                    background: `linear-gradient(${grad.angle}deg, ${grad.from} 0%, ${grad.to} 100%)`,
                }}
                aria-hidden="true"
            >
                {anchor.kind === 'emoji' ? (
                    <span className="select-none text-[48px] leading-none drop-shadow-sm">{anchor.value}</span>
                ) : anchor.kind === 'letter' ? (
                    <span className="select-none text-4xl font-bold text-foreground/70 drop-shadow-sm">{anchor.value}</span>
                ) : (
                    <anchor.Icon className="h-12 w-12 text-foreground/70 drop-shadow-sm" />
                )}
            </div>

            {/* Body */}
            <div className="flex flex-1 flex-col p-4">
                <div className="mb-2">{categoryPill}</div>
                <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">
                    {skill.name}
                </h3>
                {skill.description ? (
                    <p className="mt-1.5 line-clamp-3 text-[12px] leading-relaxed text-muted-foreground">
                        {skill.description}
                    </p>
                ) : (
                    <p className="mt-1.5 line-clamp-1 text-[12px] italic leading-relaxed text-muted-foreground/60">
                        {skill.slug}
                    </p>
                )}

                {/* Meta */}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/30 pt-2.5">
                    {metaRow}
                    {projectChip}
                </div>
            </div>
        </article>
    )
}
