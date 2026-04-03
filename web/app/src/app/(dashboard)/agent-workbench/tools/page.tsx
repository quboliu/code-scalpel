'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, ChevronDown, ChevronRight, Loader2, Shield, Zap } from 'lucide-react'
import { api, AgentToolMeta } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/lib/i18n'

const CATEGORIES = ['all', 'graph', 'file', 'meta', 'generation'] as const
const CATEGORY_COLORS: Record<string, string> = {
    graph: 'bg-blue-100 text-blue-700',
    file: 'bg-green-100 text-green-700',
    meta: 'bg-amber-100 text-amber-700',
    generation: 'bg-purple-100 text-purple-700',
}

export default function ToolsPage() {
    const { t } = useI18n()
    const [search, setSearch] = useState('')
    const [category, setCategory] = useState<string>('all')
    const [expanded, setExpanded] = useState<Set<string>>(new Set())

    const { data, isLoading } = useQuery({
        queryKey: ['workbench-tools-detail'],
        queryFn: () => api.agent.listTools(),
    })

    const { data: obsData } = useQuery({
        queryKey: ['workbench-obs'],
        queryFn: () => api.observability.getAgent(),
    })

    const tools = ((data as any)?.tools ?? []) as AgentToolMeta[]
    const toolStats = new Map(
        (obsData?.tool_stats ?? []).map(s => [s.tool_name, s])
    )

    const filtered = tools.filter(t => {
        if (category !== 'all' && t.category !== category) return false
        if (search) {
            const q = search.toLowerCase()
            return t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)
        }
        return true
    })

    const toggle = (name: string) => {
        setExpanded(prev => {
            const next = new Set(prev)
            next.has(name) ? next.delete(name) : next.add(name)
            return next
        })
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        placeholder={t('workbench.tools.search')}
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="pl-9"
                    />
                </div>
                <div className="flex gap-1">
                    {CATEGORIES.map(cat => (
                        <button
                            key={cat}
                            onClick={() => setCategory(cat)}
                            className={`px-3 py-1.5 text-xs rounded-md transition-colors ${
                                category === cat
                                    ? 'bg-foreground text-background font-medium'
                                    : 'bg-muted text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            {cat === 'all' ? t('workbench.tools.all') : cat}
                        </button>
                    ))}
                </div>
            </div>

            {isLoading ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                    <Loader2 className="h-5 w-5 mr-2 animate-spin" /> Loading...
                </div>
            ) : (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {filtered.map(tool => {
                        const stats = toolStats.get(tool.name)
                        const isExpanded = expanded.has(tool.name)
                        return (
                            <Card key={tool.name} className="overflow-hidden">
                                <CardContent className="p-4">
                                    <div className="flex items-start justify-between gap-2 mb-2">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="font-mono text-sm font-medium">{tool.name}</span>
                                                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${CATEGORY_COLORS[tool.category] || 'bg-gray-100 text-gray-600'}`}>
                                                    {tool.category}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex gap-1 shrink-0">
                                            {tool.is_read_only && (
                                                <Badge variant="outline" className="text-[10px] px-1 py-0 gap-0.5 text-green-600 border-green-200">
                                                    <Shield className="h-2.5 w-2.5" />{t('workbench.tools.readOnly')}
                                                </Badge>
                                            )}
                                            {tool.is_concurrency_safe && (
                                                <Badge variant="outline" className="text-[10px] px-1 py-0 gap-0.5 text-blue-600 border-blue-200">
                                                    <Zap className="h-2.5 w-2.5" />{t('workbench.tools.concurrent')}
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                    <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{tool.description}</p>

                                    {/* Usage stats */}
                                    {stats && (
                                        <div className="flex gap-4 text-[11px] text-muted-foreground mb-2">
                                            <span>{t('workbench.tools.calls')}: <strong>{stats.call_count}</strong></span>
                                            <span>{t('workbench.tools.avgDuration')}: <strong>{Math.round(stats.avg_duration_ms)}ms</strong></span>
                                            {stats.error_count > 0 && (
                                                <span className="text-red-500">{t('workbench.tools.errorRate')}: <strong>{stats.error_count}</strong></span>
                                            )}
                                        </div>
                                    )}

                                    {/* Parameters (collapsible) */}
                                    {tool.parameters?.length > 0 && (
                                        <div>
                                            <button
                                                onClick={() => toggle(tool.name)}
                                                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                                            >
                                                {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                                {t('workbench.tools.params')} ({tool.parameters.length})
                                            </button>
                                            {isExpanded && (
                                                <div className="mt-2 space-y-1">
                                                    {tool.parameters.map(p => (
                                                        <div key={p.name} className="flex items-baseline gap-2 text-[11px]">
                                                            <code className="font-mono text-foreground">{p.name}</code>
                                                            <span className="text-muted-foreground">{p.type}</span>
                                                            {p.required && <span className="text-red-400">*</span>}
                                                            <span className="text-muted-foreground truncate">{p.description}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
