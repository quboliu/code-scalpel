'use client'

import { useMemo, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { Search, X, Layers } from 'lucide-react'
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

const ENGINE_OPTIONS = ['mermaid', 'plantuml', 'graphviz', 'd2', 'excalidraw', 'drawio'] as const
const KIND_OPTIONS = [
    { value: '', label: '全部来源' },
    { value: 'builtin', label: '内置' },
    { value: 'user', label: '用户' },
    { value: 'ai_generated', label: 'AI 生成' },
] as const

/**
 * /diagram-sets — Diagram Sets 管理页。
 *
 * 与 /workbench/draw 内 DiagramLibrary modal 的差别：
 *  · 全屏 grid（modal 是分类 tab + 行卡）
 *  · 全部 sourceKind 都可见，并增加引擎筛选
 *  · 详情抽屉支持编辑名称 / 描述 / 标签、重新索引、删除
 *
 * 创建新条目当前由「在 /workbench/draw 中另存为图集」流程承担（P5 范围；UI 暂未实装），
 * 此页 P5-β 仅做读 / 编辑 / 删除 / 重索引。
 */
export default function DiagramSetsPage() {
    const { locale } = useI18n()
    // task 202605190202 P1-6: 旧 /graph-templates/:id 跳转过来时带 query
    // ?from=legacy&legacy_id=<uuid>。显示一行可关闭的 banner 告诉用户根因。
    const searchParams = useSearchParams()
    const legacyId = searchParams.get('from') === 'legacy' ? searchParams.get('legacy_id') : null
    const [legacyDismissed, setLegacyDismissed] = useState(false)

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
        // Phase B（资产模型）：/diagram-sets 是「我的图」资产模块——owner-scoped，
        // 含我的私有草稿 + 已发布（非 builtin、非他人）。公共浏览在 Market。
        scope: 'mine',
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
        <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-background text-foreground">
            <header className="flex items-center justify-between border-b border-border px-6 py-3">
                <div>
                    <h1 className="text-lg font-semibold">{locale === 'zh' ? '我的图' : 'My Diagrams'}</h1>
                    <p className="text-xs text-muted-foreground">
                        {locale === 'zh'
                            ? '管理你自己的图（私有 / 已发布）。发布后进入 Market 社区；浏览社区图请到 Market。'
                            : 'Manage your own diagrams (private / published). Publishing pushes to the Market community.'}
                    </p>
                </div>
                {/* Phase B：「我的图」资产模块，新建走 Workbench 画图。 */}
                <a
                    href="/workbench/draw"
                    className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/5 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10"
                >
                    + {locale === 'zh' ? '新建图' : 'New diagram'}
                </a>
            </header>

            {/* legacy redirect banner (task 202605190202 P1-6) */}
            {legacyId && !legacyDismissed && (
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

            <section className="space-y-3 border-b border-border px-6 py-3">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[240px] flex-1">
                        <Search className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
                        <input
                            type="search"
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            placeholder="搜索名称 / 描述…"
                            className="w-full rounded-md border border-border bg-background pl-7 pr-2 py-1.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                        />
                    </div>
                    <select
                        value={engine}
                        onChange={(e) => setEngine(e.target.value)}
                        className="rounded-md border border-border bg-background px-2 py-1.5 text-sm focus:border-primary focus:outline-none"
                    >
                        <option value="">全部引擎</option>
                        {ENGINE_OPTIONS.map((e) => (
                            <option key={e} value={e}>
                                {e}
                            </option>
                        ))}
                    </select>
                    <select
                        value={sourceKind}
                        onChange={(e) => setSourceKind(e.target.value)}
                        className="rounded-md border border-border bg-background px-2 py-1.5 text-sm focus:border-primary focus:outline-none"
                    >
                        {KIND_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                    <span className="ml-auto text-xs text-muted-foreground">{total} 条</span>
                </div>
                {availableTags.length > 0 ? (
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
                ) : null}
            </section>

            <main className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                {loading && items.length === 0 ? (
                    <PageMessage text="加载中…" />
                ) : error ? (
                    <PageMessage text={`加载失败：${error}`} />
                ) : items.length === 0 ? (
                    <PageMessage text="没有匹配的图集" />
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
                    <div className="mt-6">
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
                    <div className="mt-6">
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
            </main>

            <DiagramDetailDrawer
                diagram={detail}
                open={!!detail}
                onClose={() => setDetailId(null)}
                onChanged={refetch}
                onDeleted={refetch}
            />
        </div>
    )
}

function PageMessage({ text }: { text: string }) {
    return (
        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {text}
        </div>
    )
}
