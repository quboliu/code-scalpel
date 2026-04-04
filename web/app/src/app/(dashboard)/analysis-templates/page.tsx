'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList, Search, Sparkles } from 'lucide-react'
import { api, type CardDeck } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'

const CATEGORY_LABELS: Record<string, { label: string; color: string }> = {
    analysis: { label: '分析', color: 'bg-blue-100 text-blue-700' },
    generation: { label: '生成', color: 'bg-emerald-100 text-emerald-700' },
    custom: { label: '自定义', color: 'bg-gray-100 text-gray-700' },
}

export default function AnalysisTemplatesPage() {
    const { t } = useI18n()
    const [search, setSearch] = useState('')
    const [categoryFilter, setCategoryFilter] = useState<string | null>(null)

    const { data, isLoading } = useQuery({
        queryKey: ['analysis-templates'],
        queryFn: () => api.agent.listCardDecks(),
    })

    const allDecks = data?.card_decks ?? []

    // Filter decks
    const filtered = useMemo(() => {
        let result = allDecks
        if (categoryFilter) {
            result = result.filter((d) => d.category === categoryFilter)
        }
        if (search.trim()) {
            const q = search.toLowerCase()
            result = result.filter(
                (d) =>
                    d.name.toLowerCase().includes(q) ||
                    (d.description || '').toLowerCase().includes(q) ||
                    d.slug.toLowerCase().includes(q)
            )
        }
        return result
    }, [allDecks, categoryFilter, search])

    // Category counts
    const categoryCounts = useMemo(() => {
        const counts: Record<string, number> = {}
        for (const d of allDecks) {
            counts[d.category] = (counts[d.category] || 0) + 1
        }
        return counts
    }, [allDecks])

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                    {t('layout.analysisTemplates')}
                </h1>
            </div>

            {/* Filters */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                    <button
                        onClick={() => setCategoryFilter(null)}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all ${
                            categoryFilter === null
                                ? 'border-foreground/20 bg-foreground text-background shadow-sm'
                                : 'border-border bg-background text-muted-foreground hover:border-foreground/20 hover:bg-muted/50'
                        }`}
                    >
                        全部
                        <span className="rounded-full bg-white/20 px-1.5 py-0 text-[10px]">{allDecks.length}</span>
                    </button>
                    {Object.entries(CATEGORY_LABELS).map(([key, { label }]) => {
                        const count = categoryCounts[key] || 0
                        if (count === 0) return null
                        const isActive = categoryFilter === key
                        return (
                            <button
                                key={key}
                                onClick={() => setCategoryFilter(isActive ? null : key)}
                                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all ${
                                    isActive
                                        ? 'border-foreground/20 bg-foreground text-background shadow-sm'
                                        : 'border-border bg-background text-muted-foreground hover:border-foreground/20 hover:bg-muted/50'
                                }`}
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
                        placeholder="搜索模板..."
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
                        <ClipboardList className="mx-auto h-10 w-10 text-muted-foreground/40" />
                        <h2 className="mt-3 text-lg font-semibold text-foreground">暂无分析模板</h2>
                        <p className="mt-1 text-sm text-muted-foreground">分析模板可通过 Agent 卡组管理创建</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((deck) => (
                        <AnalysisTemplateCard key={deck.id} deck={deck} />
                    ))}
                </div>
            )}
        </div>
    )
}

function AnalysisTemplateCard({ deck }: { deck: CardDeck }) {
    const catMeta = CATEGORY_LABELS[deck.category] || CATEGORY_LABELS.custom
    const steps = (() => {
        try { return JSON.parse(deck.steps || '[]') as any[] }
        catch { return [] }
    })()

    return (
        <div className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)] hover:-translate-y-1 hover:border-border/90">
            {/* Header gradient */}
            <div className="flex h-[60px] items-center justify-between bg-gradient-to-r from-slate-50 to-gray-50 px-4 border-b border-border/30">
                <div className="flex items-center gap-2">
                    <Badge className={`text-[10px] ${catMeta.color}`}>{catMeta.label}</Badge>
                    <Badge variant="outline" className="text-[10px]">
                        {deck.execution_mode === 'freeform' ? '自由模式' : '固定步骤'}
                    </Badge>
                </div>
                {deck.visibility === 'system' && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                        <Sparkles className="h-2.5 w-2.5" /> 内置
                    </span>
                )}
            </div>

            {/* Content */}
            <div className="flex flex-1 flex-col p-4">
                <p className="text-sm font-semibold text-foreground">{deck.name}</p>
                <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-muted-foreground">
                    {deck.description || deck.slug}
                </p>
                <div className="mt-3 flex items-center gap-2 pt-2 border-t border-border/30 text-[11px] text-muted-foreground">
                    <span>{steps.length} 步骤</span>
                    <span>·</span>
                    <span>{deck.output_format === 'artifact' ? '制品输出' : '报告输出'}</span>
                </div>
            </div>
        </div>
    )
}
