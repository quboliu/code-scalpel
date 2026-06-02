'use client'

/**
 * /diagram-sets — 我的图 + 图范式 双视图页
 *
 * Tab「图」：现有「我的图」scope=mine 列表（Phase B 已上线，不破坏）
 *           包含：DiagramCard + DiagramDetailDrawer + 发布/fork 抽屉
 *           + Phase C1 只读汇聚（codeset Space 图文件）
 * Tab「图范式」：DiagramParadigmWorkspace（图范式管理 + 蒸馏工作台）
 *
 * 镜像 /doc-collections（写作范式双视图结构），风格保持一致。
 * task: 202606012100-phase-c-aggregation（Slice 2b 前端）
 *
 * TODO(diagram-paradigm S3): 绑定（DiagramSet↔图范式）+ Draw agent 消费 + @图范式
 */

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { GitFork, Layers, Search, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { DiagramCard } from '@/app/(dashboard)/workbench/draw/components/library/DiagramCard'
import { TagFilter } from '@/app/(dashboard)/workbench/draw/components/library/TagFilter'
import {
    useDiagramSets,
    type DiagramSetRow,
} from '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'
import { DiagramDetailDrawer } from './_components/DiagramDetailDrawer'
import { useI18n } from '@/lib/i18n'
import { api, type SpaceFileItem } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DiagramParadigmWorkspace } from '@/components/diagram-paradigm/DiagramParadigmWorkspace'

const ENGINE_OPTIONS = ['mermaid', 'plantuml', 'graphviz', 'd2', 'excalidraw', 'drawio'] as const
const KIND_OPTIONS = [
    { value: '', label: '全部来源' },
    { value: 'builtin', label: '内置' },
    { value: 'user', label: '用户' },
    { value: 'ai_generated', label: 'AI 生成' },
] as const

export default function DiagramSetsPage() {
    const { locale } = useI18n()

    // task 202605190202 P1-6: 旧 /graph-templates/:id 跳转过来时带 query
    // ?from=legacy&legacy_id=<uuid>。显示一行可关闭的 banner 告诉用户根因。
    const searchParams = useSearchParams()
    const legacyId = searchParams.get('from') === 'legacy' ? searchParams.get('legacy_id') : null
    const [legacyDismissed, setLegacyDismissed] = useState(false)

    // 双视图切换（镜像 /doc-collections 的 activeView 模式）
    const [activeView, setActiveView] = useState<'diagrams' | 'paradigms'>('diagrams')

    // 进入图范式工作台时隐藏页面级头部（让工作台沉浸全屏）
    const [paradigmWorkbenchActive, setParadigmWorkbenchActive] = useState(false)

    // 「我的图」Tab 状态
    const [q, setQ] = useState('')
    const [engine, setEngine] = useState<string>('')
    const [sourceKind, setSourceKind] = useState<string>('')
    const [selectedTags, setSelectedTags] = useState<string[]>([])
    const [detailId, setDetailId] = useState<string | null>(null)

    const { items, total, loading, error, refetch } = useDiagramSets({
        q: q.trim() || undefined,
        engine: engine || undefined,
        sourceKind: (sourceKind as 'builtin' | 'user' | 'ai_generated' | undefined) || undefined,
        tags: selectedTags.length ? selectedTags : undefined,
        // 开发测试阶段（2026-06-02 用户决定）：/diagram-sets 同时展示平台示例库（builtin）
        // + 我的图，让这套图在 /diagram-sets 与 Market 两边都可见，便于测试。
        // 走 default scope（applyVisibleScope = builtin OR published OR 我的），
        // 内置/我的 可经下方 sourceKind 筛选条区分。
        // 生产若要恢复严格「我的图」owner-scoped 语义，改回 scope: 'mine' 即可。
        scope: undefined,
        pageSize: 200,
    })

    const availableTags = useMemo(() => {
        const counts = new Map<string, number>()
        for (const d of items) {
            for (const t of d.tags) counts.set(t.tag, (counts.get(t.tag) ?? 0) + 1)
        }
        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([t]) => t)
    }, [items])

    const detail: DiagramSetRow | null = detailId
        ? items.find((d) => d.id === detailId) ?? null
        : null

    // Phase C1（只读汇聚）：来自我的 codeset Space 的图文件
    // task 202606012100-phase-c-aggregation。
    // TODO(phase-c2): lazy promotion / codeset↔Document 绑定。
    const router = useRouter()
    const spaceDiagramQuery = useQuery({
        queryKey: ['space-my-files-diagrams'],
        queryFn: () => api.space.listMyFiles({ kinds: 'graphviz,drawio,excalidraw,d2,svg', page_size: 50 }),
    })
    const spaceDiagramFiles: SpaceFileItem[] = spaceDiagramQuery.data?.items || []

    return (
        <Tabs
            value={activeView}
            onValueChange={(v) => setActiveView(v as 'diagrams' | 'paradigms')}
            className="flex flex-col h-[calc(100vh-3.5rem)]"
        >
            {/* 进入图范式工作台时隐藏页面级头部，让工作台沉浸全屏 */}
            {!(activeView === 'paradigms' && paradigmWorkbenchActive) && (
                <>
                    {/* Header（与 /doc-collections 风格一致） */}
                    <div className="-mx-6 px-6 pb-3 pt-5">
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">
                            {locale === 'zh' ? '我的图与图范式' : 'My Diagrams & Paradigms'}
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            {locale === 'zh'
                                ? '统一浏览我的图与图范式'
                                : 'Browse your diagrams and diagram paradigms in one place'}
                        </p>
                    </div>

                    {/* 吸顶工具条：Tabs + 图 Tab 的筛选控件 */}
                    <div className="sticky top-0 z-20 -mx-6 flex flex-wrap items-center gap-3 border-b border-border/40 bg-background/85 px-6 py-2.5 backdrop-blur-md">
                        <TabsList className="bg-muted/60">
                            <TabsTrigger value="diagrams" className="gap-1.5">
                                <Layers className="h-3.5 w-3.5" />
                                {locale === 'zh' ? '图' : 'Diagrams'}
                            </TabsTrigger>
                            <TabsTrigger value="paradigms" className="gap-1.5">
                                <GitFork className="h-3.5 w-3.5" />
                                {locale === 'zh' ? '图范式' : 'Diagram Paradigms'}
                            </TabsTrigger>
                        </TabsList>

                        {/* 「图」Tab 筛选区（仅在图 Tab 时显示） */}
                        {activeView === 'diagrams' && (
                            <>
                                <div className="relative min-w-[200px] max-w-md flex-1">
                                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                                    <input
                                        type="search"
                                        value={q}
                                        onChange={(e) => setQ(e.target.value)}
                                        placeholder={locale === 'zh' ? '搜索名称 / 描述…' : 'Search name / description…'}
                                        className="h-9 w-full rounded-full border border-input bg-muted/40 pl-9 pr-3 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:bg-background focus:ring-2 focus:ring-ring/30"
                                    />
                                </div>
                                <select
                                    value={engine}
                                    onChange={(e) => setEngine(e.target.value)}
                                    className="h-9 rounded-md border border-border bg-background px-2 text-sm focus:border-primary focus:outline-none"
                                >
                                    <option value="">{locale === 'zh' ? '全部引擎' : 'All engines'}</option>
                                    {ENGINE_OPTIONS.map((e) => (
                                        <option key={e} value={e}>{e}</option>
                                    ))}
                                </select>
                                <select
                                    value={sourceKind}
                                    onChange={(e) => setSourceKind(e.target.value)}
                                    className="h-9 rounded-md border border-border bg-background px-2 text-sm focus:border-primary focus:outline-none"
                                >
                                    {KIND_OPTIONS.map((o) => (
                                        <option key={o.value} value={o.value}>{o.label}</option>
                                    ))}
                                </select>
                                <span className="ml-auto text-xs text-muted-foreground">{total} 条</span>
                                <a
                                    href="/workbench/draw"
                                    className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/5 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10"
                                >
                                    + {locale === 'zh' ? '新建图' : 'New diagram'}
                                </a>
                            </>
                        )}
                    </div>
                </>
            )}

            {/* legacy redirect banner (task 202605190202 P1-6) */}
            {legacyId && !legacyDismissed && activeView === 'diagrams' && (
                <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-6 py-2 text-xs text-amber-800 dark:border-amber-700/30 dark:bg-amber-900/20 dark:text-amber-200">
                    <span>
                        你从旧地址 <code className="rounded bg-amber-100 px-1 dark:bg-amber-800/40">/graph-templates/{legacyId.slice(0, 8)}…</code>{' '}
                        跳转过来。该 ID 是旧 templates 体系遗留的标识，在新图集系统里没有对应行。
                        请在下方列表里重新挑选。
                    </span>
                    <button
                        type="button"
                        onClick={() => setLegacyDismissed(true)}
                        className="ml-auto rounded p-1 hover:bg-amber-200/50 dark:hover:bg-amber-700/30"
                        aria-label="关闭提示"
                    >
                        <X size={12} />
                    </button>
                </div>
            )}

            {/* ─── Tab：图 ─────────────────────────────────────────────────── */}
            <TabsContent value="diagrams" className="mt-0 flex-1 overflow-y-auto min-h-0">
                {/* 标签筛选栏 */}
                {availableTags.length > 0 && (
                    <div className="px-6 py-3 border-b border-border">
                        <TagFilter
                            available={availableTags}
                            selected={selectedTags}
                            onToggle={(tag) =>
                                setSelectedTags((prev) =>
                                    prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
                                )
                            }
                            onClear={() => setSelectedTags([])}
                            max={20}
                        />
                    </div>
                )}

                <div className="px-6 py-4 space-y-6">
                    {loading && items.length === 0 ? (
                        <PageMessage text={locale === 'zh' ? '加载中…' : 'Loading…'} />
                    ) : error ? (
                        <PageMessage text={`${locale === 'zh' ? '加载失败：' : 'Load failed: '}${error}`} />
                    ) : items.length === 0 ? (
                        <EmptyMine locale={locale} hasSpaceFiles={spaceDiagramFiles.length > 0} />
                    ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            {items.map((d) => (
                                // 我的图：可编辑详情 + 重索引（管理在本模块）。
                                <DiagramCard
                                    key={d.id}
                                    diagram={d}
                                    onEdit={(id) => setDetailId(id)}
                                    onReindex={async (id) => {
                                        const { reindexDiagramSet } = await import(
                                            '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'
                                        )
                                        await reindexDiagramSet(id).catch(() => {})
                                        setTimeout(refetch, 1500)
                                    }}
                                />
                            ))}
                        </div>
                    )}

                    {/* Phase C1（只读汇聚）：来自我的 codeset Space 的图文件。
                        追加分组，不破坏上方 scope=mine 的 DiagramSet 列表 + 发布抽屉。
                        task 202606012100-phase-c-aggregation。 */}
                    {spaceDiagramQuery.isLoading ? (
                        <div>
                            <div className="mb-3 flex items-center gap-2">
                                <span className="text-sm font-semibold text-muted-foreground">
                                    {locale === 'zh' ? '来自我的 codeset' : 'From my codesets'}
                                </span>
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                {[...Array(4)].map((_, i) => (
                                    <Skeleton key={i} className="h-[72px] rounded-lg" />
                                ))}
                            </div>
                        </div>
                    ) : spaceDiagramFiles.length > 0 ? (
                        <div>
                            <div className="mb-3 flex items-center gap-2">
                                <span className="text-sm font-semibold text-muted-foreground">
                                    {locale === 'zh' ? '来自我的 codeset' : 'From my codesets'}
                                </span>
                                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                                    {spaceDiagramFiles.length}
                                </span>
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                                {spaceDiagramFiles.map((file) => (
                                    <button
                                        key={file.id}
                                        type="button"
                                        onClick={() => router.push(`/codesets/${file.project_id}/space`)}
                                        className="flex flex-col gap-1 rounded-lg border border-border/60 bg-card px-4 py-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-border hover:shadow-md"
                                        title={locale === 'zh' ? '在 codeset 中打开' : 'Open in codeset'}
                                    >
                                        <div className="flex items-center gap-2 overflow-hidden">
                                            <Layers className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                                            <span className="truncate text-[13px] font-medium text-foreground">
                                                {file.name}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                            <span className="inline-flex items-center gap-1 truncate rounded bg-muted/60 px-1.5 py-0.5">
                                                {file.project_name}
                                            </span>
                                            <span className="shrink-0 opacity-50">·</span>
                                            <span className="shrink-0">{file.file_kind}</span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : null}
                </div>
            </TabsContent>

            {/* ─── Tab：图范式 ───────────────────────────────────────────── */}
            <TabsContent
                value="paradigms"
                className={
                    paradigmWorkbenchActive
                        ? 'mt-0 flex-1 min-h-0'
                        : 'mt-0 flex-1 min-h-0 overflow-y-auto px-6 py-6'
                }
            >
                <DiagramParadigmWorkspace onWorkbenchActiveChange={setParadigmWorkbenchActive} />
            </TabsContent>

            {/* 「我的图」详情抽屉（scope=mine + 发布/fork，Phase B 已上线，不破坏） */}
            <DiagramDetailDrawer
                diagram={detail}
                open={!!detail}
                onClose={() => setDetailId(null)}
                onChanged={refetch}
                onDeleted={refetch}
            />
        </Tabs>
    )
}

function PageMessage({ text }: { text: string }) {
    return (
        <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
            {text}
        </div>
    )
}

// 「我的图」空态：本页是 owner-scoped 资产模块（不含平台示例库）。引导用户去 Market
// 浏览/Fork 平台示例图，或直接新建。避免用户误以为「图丢了」。
function EmptyMine({ locale, hasSpaceFiles }: { locale: string; hasSpaceFiles: boolean }) {
    const zh = locale === 'zh'
    return (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border/60 bg-muted/20 px-6 py-12 text-center">
            <Layers className="h-8 w-8 text-muted-foreground/50" />
            <div>
                <p className="text-sm font-medium text-foreground">
                    {zh ? '你还没有自己的图' : 'You have no diagrams yet'}
                </p>
                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                    {zh
                        ? '本页只显示「我的图」。平台预置的示例图库已移到 Market —— 去 Market 浏览并一键 Fork 到这里，或直接新建一张图。'
                        : 'This page shows only your own diagrams. The platform sample library now lives in the Market — browse and fork from there, or create a new diagram.'}
                </p>
                {hasSpaceFiles && (
                    <p className="mt-1 text-xs text-muted-foreground/80">
                        {zh ? '（下方是来自你 codeset 的图文件）' : '(Diagram files from your codesets are listed below.)'}
                    </p>
                )}
            </div>
            <div className="mt-1 flex items-center gap-2">
                <a
                    href="/market?type=diagram"
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted"
                >
                    {zh ? '去 Market 浏览' : 'Browse Market'}
                </a>
                <a
                    href="/workbench/draw"
                    className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/5 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10"
                >
                    + {zh ? '新建图' : 'New diagram'}
                </a>
            </div>
        </div>
    )
}
