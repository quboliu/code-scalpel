'use client'

import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Boxes, Check, ChevronDown, FolderInput, Grid2x2, LayoutGrid, List, Search, SlidersHorizontal, Sparkles } from 'lucide-react'
import { api, type Skill } from '@/lib/api'
import { useI18n, type Locale } from '@/lib/i18n'
import { SkillDetailModal } from '@/components/skills/skill-detail-modal'
import { cn, formatDate } from '@/lib/utils'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { AssetCard, type AssetCardTag } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { getCategoryIcon } from './_components/skill-visual'

const TARGET_LABELS: Record<string, { zh: string; en: string }> = {
    codeset: { zh: '代码集', en: 'Codeset' },
    document: { zh: '文档', en: 'Document' },
    draw: { zh: '绘图', en: 'Draw' },
}

const OUTPUT_LABELS: Record<string, { zh: string; en: string }> = {
    artifact: { zh: '制品', en: 'Artifact' },
    markdown_report: { zh: '报告', en: 'Report' },
}

const CATEGORY_LABELS: Record<string, { zh: string; en: string }> = {
    analysis: { zh: '分析', en: 'Analysis' },
    generation: { zh: '生成', en: 'Generation' },
    exploration: { zh: '探索', en: 'Exploration' },
    custom: { zh: '自定义', en: 'Custom' },
}

const CATEGORY_OPTIONS = ['analysis', 'generation', 'exploration', 'custom']

type LegacySkillLayoutMode = 'grid-3' | 'grid-4' | 'grid-5' | 'list'
type SkillLayoutMode = 'grid' | 'list'
type SkillGridColumns = 3 | 4 | 5

const SKILL_LAYOUT_STORAGE_KEY = 'skills.layoutPreference.v2'
const LEGACY_SKILL_LAYOUT_STORAGE_KEY = 'skills.layoutMode.v1'
const DEFAULT_LAYOUT_MODE: SkillLayoutMode = 'grid'
const DEFAULT_GRID_COLUMNS: SkillGridColumns = 3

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
    if (columns === 4) return 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
    if (columns === 5) return 'sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
    return 'sm:grid-cols-2 lg:grid-cols-3'
}

function layoutButtonClass(active: boolean): string {
    return cn(
        'inline-flex h-8 items-center justify-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-black/[0.08]',
        active
            ? 'bg-primary text-primary-foreground shadow-sm'
            : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950',
    )
}

const CARD_SIZE_OPTIONS: { columns: SkillGridColumns; zh: string; en: string; zhHint: string; enHint: string }[] = [
    { columns: 3, zh: '大', en: 'Large', zhHint: '每行 3 个', enHint: '3 per row' },
    { columns: 4, zh: '中', en: 'Medium', zhHint: '每行 4 个', enHint: '4 per row' },
    { columns: 5, zh: '小', en: 'Small', zhHint: '每行 5 个', enHint: '5 per row' },
]

function cardSizeLabel(columns: SkillGridColumns, locale: Locale): string {
    const option = CARD_SIZE_OPTIONS.find((item) => item.columns === columns) ?? CARD_SIZE_OPTIONS[1]
    return locale === 'zh' ? option.zh : option.en
}

function labelFor(map: Record<string, { zh: string; en: string }>, key: string, locale: Locale) {
    const item = map[key]
    if (!item) return key
    return locale === 'zh' ? item.zh : item.en
}

export default function SkillsPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const [search, setSearch] = useState('')
    const [categoryFilter, setCategoryFilter] = useState<string | null>(null)
    const [selectedSkill, setSelectedSkill] = useState<Skill | null>(null)
    const [layoutMode, setLayoutMode] = useState<SkillLayoutMode>(DEFAULT_LAYOUT_MODE)
    const [gridColumns, setGridColumns] = useState<SkillGridColumns>(DEFAULT_GRID_COLUMNS)
    const [filtersOpen, setFiltersOpen] = useState(false)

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
        const map: Record<string, string> = {}
        for (const project of projectsData?.projects ?? []) map[project.id] = project.name
        return map
    }, [projectsData])

    const allSkills = data?.skills ?? []

    const filtered = useMemo(() => {
        let result = allSkills
        if (categoryFilter) {
            result = result.filter((skill) => skill.category === categoryFilter)
        }
        if (search.trim()) {
            const q = search.toLowerCase()
            result = result.filter(
                (skill) =>
                    skill.name.toLowerCase().includes(q) ||
                    (skill.description || '').toLowerCase().includes(q) ||
                    skill.slug.toLowerCase().includes(q),
            )
        }
        return result
    }, [allSkills, categoryFilter, search])

    const categoryCounts = useMemo(() => {
        const counts: Record<string, number> = {}
        for (const skill of allSkills) counts[skill.category] = (counts[skill.category] || 0) + 1
        return counts
    }, [allSkills])

    const categoryOptions = useMemo(
        () => Array.from(new Set([...CATEGORY_OPTIONS, ...Object.keys(categoryCounts)])),
        [categoryCounts],
    )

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
    const activeFilterCount = categoryFilter ? 1 : 0

    const filterSections: FilterRailSection[] = [
        {
            id: 'category',
            title: zh ? '分类' : 'Category',
            items: [
                {
                    id: 'all',
                    label: zh ? '全部' : 'All',
                    selected: categoryFilter === null,
                    onToggle: () => setCategoryFilter(null),
                    count: allSkills.length,
                },
                ...categoryOptions.map((category) => {
                    const count = categoryCounts[category] || 0
                    const active = categoryFilter === category
                    return {
                        id: category,
                        label: labelFor(CATEGORY_LABELS, category, locale),
                        selected: active,
                        onToggle: () => {
                            if (count === 0 && !active) return
                            setCategoryFilter(active ? null : category)
                        },
                        count,
                        disabled: count === 0 && !active,
                        icon: <CategoryIcon category={category} />,
                    }
                }),
            ],
        },
    ]

    return (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="space-y-5">
                <PageHeader
                    title={t('layout.skills')}
                    count={`${filtered.length}${filtered.length !== allSkills.length ? ` / ${allSkills.length}` : ''} ${
                        zh ? '个技能' : filtered.length === 1 ? 'skill' : 'skills'
                    }`}
                    description={zh ? '技能是可命名、可复用、可调用的能力单元' : 'Skills are named, reusable capabilities for agents.'}
                    action={
                        <Link href="/tack/skills">
                            <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                                <Sparkles className="h-3.5 w-3.5" />
                                {zh ? '管理技能' : 'Manage skills'}
                            </Button>
                        </Link>
                    }
                />

                <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
                    <FilterRail
                        title={zh ? '筛选' : 'Filters'}
                        activeCount={activeFilterCount}
                        sections={filterSections}
                        clearLabel={zh ? '清除' : 'Clear'}
                        onClear={() => setCategoryFilter(null)}
                        className="sticky top-4 hidden self-start lg:block"
                    />

                    <main className="min-w-0 space-y-4">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <div className="inline-flex h-9 shrink-0 items-center rounded-full border border-black/[0.08] bg-white p-0.5 text-neutral-500">
                                <button
                                    type="button"
                                    title={zh ? `网格：每行 ${gridColumns} 个` : `Grid: ${gridColumns} per row`}
                                    aria-pressed={!isListLayout}
                                    onClick={() => setPreferredLayoutMode('grid')}
                                    className={layoutButtonClass(!isListLayout)}
                                >
                                    <LayoutGrid className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">{zh ? '网格' : 'Grid'}</span>
                                </button>
                                <button
                                    type="button"
                                    title={zh ? '列表：每行一张卡' : 'List: one item per row'}
                                    aria-pressed={isListLayout}
                                    onClick={() => setPreferredLayoutMode('list')}
                                    className={layoutButtonClass(isListLayout)}
                                >
                                    <List className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">{zh ? '列表' : 'List'}</span>
                                </button>
                            </div>

                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        disabled={isListLayout}
                                        aria-label={zh ? '卡片大小' : 'Card size'}
                                        title={
                                            isListLayout
                                                ? zh ? '列表视图不适用卡片大小' : 'Card size is not available in list view'
                                                : `${zh ? '卡片大小' : 'Card size'}: ${cardSizeLabel(gridColumns, locale)}`
                                        }
                                        className={cn(
                                            'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-[12px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-black/[0.05]',
                                            isListLayout
                                                ? 'cursor-not-allowed text-neutral-400 opacity-60'
                                                : 'text-neutral-600 hover:text-neutral-950',
                                        )}
                                    >
                                        <Grid2x2 className="h-3.5 w-3.5" />
                                        <span className="hidden sm:inline">{zh ? '卡片大小' : 'Card size'}</span>
                                        <span className="font-semibold">{cardSizeLabel(gridColumns, locale)}</span>
                                        <ChevronDown className="h-3.5 w-3.5 text-neutral-400" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-52 p-1.5">
                                    <div className="px-2 pb-1 pt-0.5 text-[11px] font-medium uppercase tracking-wide text-neutral-500">
                                        {zh ? '卡片大小' : 'Card size'}
                                    </div>
                                    {CARD_SIZE_OPTIONS.map((option) => {
                                        const active = gridColumns === option.columns
                                        return (
                                            <DropdownMenuItem
                                                key={option.columns}
                                                onSelect={() => setPreferredGridColumns(option.columns)}
                                                className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5"
                                            >
                                                <DensityThumb columns={option.columns} active={active} />
                                                <span className="flex flex-1 flex-col">
                                                    <span className="text-[13px] font-medium leading-tight">
                                                        {zh ? option.zh : option.en}
                                                    </span>
                                                    <span className="text-[11px] text-neutral-500">
                                                        {zh ? option.zhHint : option.enHint}
                                                    </span>
                                                </span>
                                                <Check className={cn('h-3.5 w-3.5', active ? 'opacity-100' : 'opacity-0')} />
                                            </DropdownMenuItem>
                                        )
                                    })}
                                </DropdownMenuContent>
                            </DropdownMenu>

                            <button
                                type="button"
                                onClick={() => setFiltersOpen((value) => !value)}
                                className={cn(
                                    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors lg:hidden',
                                    filtersOpen || activeFilterCount > 0
                                        ? 'border-neutral-900 text-neutral-950'
                                        : 'border-black/[0.08] text-neutral-500 hover:text-neutral-950',
                                )}
                            >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                {zh ? '筛选' : 'Filters'}
                                {activeFilterCount > 0 && (
                                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                                        {activeFilterCount}
                                    </span>
                                )}
                            </button>

                            <div className="relative min-w-[180px] flex-1">
                                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                                <input
                                    type="text"
                                    aria-label={zh ? '搜索技能' : 'Search skills'}
                                    className="h-9 w-full rounded-full border border-black/[0.08] bg-neutral-50/70 pl-9 pr-4 text-[13px] text-foreground outline-none transition-colors placeholder:text-neutral-400 focus:border-black/20 focus:bg-white focus:ring-2 focus:ring-black/[0.05]"
                                    placeholder={zh ? '搜索技能...' : 'Search skills...'}
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                />
                            </div>
                        </div>

                        {filtersOpen && (
                            <div className="rounded-xl border border-black/[0.08] bg-white p-3 lg:hidden">
                                <FilterRail
                                    title={zh ? '筛选' : 'Filters'}
                                    activeCount={activeFilterCount}
                                    sections={filterSections}
                                    clearLabel={zh ? '清除' : 'Clear'}
                                    onClear={() => setCategoryFilter(null)}
                                />
                            </div>
                        )}

                        {isLoading ? (
                            <AssetGrid className={isListLayout ? 'flex max-w-3xl flex-col' : getSkillGridClass(gridColumns)}>
                                {Array.from({ length: 6 }).map((_, index) => (
                                    <CardSkeleton key={index} className={isListLayout ? 'h-[88px]' : undefined} />
                                ))}
                            </AssetGrid>
                        ) : filtered.length === 0 ? (
                            <EmptyState
                                icon={<Boxes className="h-10 w-10" />}
                                title={zh ? '暂无技能' : 'No skills yet'}
                                description={zh ? '技能可在项目的 Agent 工作台中创建' : 'Skills can be created from an Agent workspace.'}
                            />
                        ) : isListLayout ? (
                            <div className="mx-auto flex max-w-3xl flex-col divide-y divide-black/[0.06] overflow-hidden rounded-xl border border-black/[0.08] bg-white">
                                {filtered.map((skill) => (
                                    <SkillListRow
                                        key={skill.id}
                                        skill={skill}
                                        projectName={skill.project_id ? projectMap[skill.project_id] : undefined}
                                        locale={locale}
                                        onClick={() => setSelectedSkill(skill)}
                                    />
                                ))}
                            </div>
                        ) : (
                            <AssetGrid className={getSkillGridClass(gridColumns)}>
                                {filtered.map((skill) => (
                                    <SkillAssetCard
                                        key={skill.id}
                                        skill={skill}
                                        projectName={skill.project_id ? projectMap[skill.project_id] : undefined}
                                        locale={locale}
                                        onClick={() => setSelectedSkill(skill)}
                                    />
                                ))}
                            </AssetGrid>
                        )}
                    </main>
                </div>

                {selectedSkill && (
                    <SkillDetailModal
                        key={selectedSkill.id}
                        skill={selectedSkill}
                        projectName={selectedSkill.project_id ? projectMap[selectedSkill.project_id] : undefined}
                        onClose={() => setSelectedSkill(null)}
                    />
                )}
            </div>
        </div>
    )
}

function DensityThumb({ columns, active }: { columns: SkillGridColumns; active: boolean }) {
    return (
        <span
            className={cn(
                'flex h-7 w-10 shrink-0 items-stretch gap-[2px] rounded-[5px] border p-[3px] transition-colors',
                active ? 'border-neutral-900/30 bg-white' : 'border-black/[0.08] bg-neutral-50',
            )}
            aria-hidden="true"
        >
            {Array.from({ length: columns }).map((_, index) => (
                <span
                    key={index}
                    className={cn('flex-1 rounded-[1.5px]', active ? 'bg-neutral-900/70' : 'bg-neutral-300')}
                />
            ))}
        </span>
    )
}

function CategoryIcon({ category }: { category: string }) {
    const Icon = getCategoryIcon(category)
    return <Icon className="h-3.5 w-3.5" />
}

function categoryIconClass(category: string) {
    if (category === 'analysis') return 'border-emerald-100 bg-emerald-50 text-emerald-700'
    if (category === 'generation') return 'border-violet-100 bg-violet-50 text-violet-700'
    if (category === 'exploration') return 'border-sky-100 bg-sky-50 text-sky-700'
    return 'border-fuchsia-100 bg-fuchsia-50 text-fuchsia-700'
}

function parseJsonArray(value: string): unknown[] {
    try {
        const parsed = JSON.parse(value || '[]') as unknown
        return Array.isArray(parsed) ? parsed : []
    } catch {
        return []
    }
}

function skillModeDescription(skill: Skill, locale: Locale) {
    const steps = parseJsonArray(skill.steps)
    const tools = parseJsonArray(skill.allowed_tools)
    if (skill.execution_mode === 'strategy') {
        return locale === 'zh' ? `策略 · ${steps.length} 步` : `Strategy · ${steps.length} steps`
    }
    if (tools.length > 0) {
        return locale === 'zh' ? `自主 · ${tools.length} 工具` : `Freeform · ${tools.length} tools`
    }
    return locale === 'zh' ? '自主 · 全部工具' : 'Freeform · all tools'
}

function skillTags(skill: Skill, locale: Locale, projectName?: string): AssetCardTag[] {
    const tags: AssetCardTag[] = [
        {
            key: 'category',
            label: labelFor(CATEGORY_LABELS, skill.category, locale),
            variant: 'category',
            value: skill.category,
        },
        {
            key: 'target',
            label: labelFor(TARGET_LABELS, skill.target_type, locale),
            variant: 'neutral',
        },
        {
            key: 'output',
            label: labelFor(OUTPUT_LABELS, skill.output_format, locale),
            variant: 'neutral',
        },
    ]
    if (skill.namespace) tags.push({ key: 'namespace', label: skill.namespace, variant: 'neutral' })
    if (projectName) tags.push({ key: 'project', label: projectName, variant: 'neutral' })
    return tags
}

function SkillAssetCard({
    skill,
    projectName,
    locale,
    onClick,
}: {
    skill: Skill
    projectName?: string
    locale: Locale
    onClick: () => void
}) {
    const Icon = getCategoryIcon(skill.category)
    const isSystem = !skill.owner_id
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onClick()
        }
    }

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onClick}
            onKeyDown={handleKeyDown}
            className="h-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-black/[0.12]"
        >
            <AssetCard
                title={skill.name}
                titleText={skill.name}
                description={skill.description || skill.slug}
                typeLabel={labelFor(CATEGORY_LABELS, skill.category, locale)}
                typeIcon={<Icon className="h-3.5 w-3.5" />}
                typeIconClassName={categoryIconClass(skill.category)}
                updatedLabel={formatDate(skill.updated_at, locale)}
                updatedTitle={formatDate(skill.updated_at, locale)}
                tags={skillTags(skill, locale, projectName)}
                footerItems={[
                    {
                        key: 'mode',
                        label: skillModeDescription(skill, locale),
                    },
                    ...(isSystem
                        ? [
                              {
                                  key: 'system',
                                  icon: <Sparkles className="h-3 w-3" />,
                                  label: locale === 'zh' ? '内置' : 'System',
                              },
                          ]
                        : []),
                ]}
            />
        </div>
    )
}

function SkillListRow({
    skill,
    projectName,
    locale,
    onClick,
}: {
    skill: Skill
    projectName?: string
    locale: Locale
    onClick: () => void
}) {
    const Icon = getCategoryIcon(skill.category)
    const isSystem = !skill.owner_id
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onClick()
        }
    }

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onClick}
            onKeyDown={handleKeyDown}
            className="group flex cursor-pointer items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-neutral-50/80 focus-visible:bg-neutral-50"
        >
            <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border', categoryIconClass(skill.category))}>
                <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h3 className="truncate text-[15px] font-semibold leading-snug text-neutral-950">{skill.name}</h3>
                    <Tag label={labelFor(CATEGORY_LABELS, skill.category, locale)} variant="category" value={skill.category} />
                    {isSystem && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-neutral-500">
                            <Sparkles className="h-3 w-3" />
                            {locale === 'zh' ? '内置' : 'System'}
                        </span>
                    )}
                </div>
                <p className="mt-0.5 line-clamp-1 text-[12px] leading-relaxed text-neutral-500">
                    {skill.description || skill.slug}
                </p>
            </div>
            <div className="hidden shrink-0 flex-col items-end gap-1 text-[11px] text-neutral-500 sm:flex">
                <span>{skillModeDescription(skill, locale)}</span>
                <span className="inline-flex items-center gap-1">
                    {projectName && <FolderInput className="h-3 w-3" />}
                    {projectName || labelFor(TARGET_LABELS, skill.target_type, locale)}
                </span>
            </div>
        </div>
    )
}
