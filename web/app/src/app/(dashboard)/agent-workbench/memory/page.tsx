'use client'

import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Brain, Search, Loader2, Hash, Tag, Clock, Trash2 } from 'lucide-react'
import { api, AgentMemoryEntry } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/lib/i18n'

const MEMORY_TYPES = [
    { value: 'all', label: 'all', color: '' },
    { value: 'project_insight', label: 'project_insight', color: 'bg-blue-100 text-blue-700' },
    { value: 'analysis_pattern', label: 'analysis_pattern', color: 'bg-green-100 text-green-700' },
    { value: 'entity_note', label: 'entity_note', color: 'bg-orange-100 text-orange-700' },
]

export default function MemoryPage() {
    const { t } = useI18n()
    const [search, setSearch] = useState('')
    const [typeFilter, setTypeFilter] = useState('all')
    const [projectFilter, setProjectFilter] = useState('all')

    const { data, isLoading } = useQuery({
        queryKey: ['workbench-memory-all'],
        queryFn: () => api.agent.listAllMemories(),
    })

    const queryClient = useQueryClient()
    const memories = data?.memories ?? []

    const deleteMutation = useMutation({
        mutationFn: ({ projectId, memoryId }: { projectId: string; memoryId: string }) =>
            api.agent.deleteMemory(projectId, memoryId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['workbench-memory-all'] })
            toast.success('Memory deleted')
        },
        onError: () => toast.error('Delete failed'),
    })

    const projects = useMemo(() => {
        const set = new Set(memories.map(m => m.project_id))
        return Array.from(set).sort()
    }, [memories])

    const filtered = useMemo(() => {
        return memories.filter(m => {
            if (typeFilter !== 'all' && m.type !== typeFilter) return false
            if (projectFilter !== 'all' && m.project_id !== projectFilter) return false
            if (search) {
                const q = search.toLowerCase()
                return m.title.toLowerCase().includes(q) || m.content.toLowerCase().includes(q)
            }
            return true
        })
    }, [memories, typeFilter, projectFilter, search])

    const typeCounts = useMemo(() => {
        const counts: Record<string, number> = {}
        memories.forEach(m => { counts[m.type] = (counts[m.type] || 0) + 1 })
        return counts
    }, [memories])

    return (
        <div className="space-y-4">
            {/* Summary stats */}
            <div className="flex gap-4 text-sm">
                <span className="text-muted-foreground">Total: <strong className="text-foreground">{memories.length}</strong></span>
                {Object.entries(typeCounts).map(([type, count]) => (
                    <span key={type} className="text-muted-foreground">{type}: <strong className="text-foreground">{count}</strong></span>
                ))}
            </div>

            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        placeholder={t('workbench.memory.search')}
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="pl-9"
                    />
                </div>
                <select
                    value={typeFilter}
                    onChange={e => setTypeFilter(e.target.value)}
                    className="rounded-md border bg-background px-3 py-2 text-sm"
                >
                    <option value="all">{t('workbench.memory.allTypes')}</option>
                    {MEMORY_TYPES.filter(t => t.value !== 'all').map(t => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                </select>
                <select
                    value={projectFilter}
                    onChange={e => setProjectFilter(e.target.value)}
                    className="rounded-md border bg-background px-3 py-2 text-sm"
                >
                    <option value="all">{t('workbench.memory.allProjects')}</option>
                    {projects.map(p => (
                        <option key={p} value={p}>{p.slice(0, 8)}...</option>
                    ))}
                </select>
            </div>

            {/* Memory list */}
            {isLoading ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                    <Loader2 className="h-5 w-5 mr-2 animate-spin" /> Loading...
                </div>
            ) : filtered.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                    <Brain className="h-10 w-10 mx-auto mb-3 opacity-30" />
                    <p className="text-sm">{t('workbench.memory.empty')}</p>
                </div>
            ) : (
                <div className="space-y-2">
                    {filtered.map(m => {
                        const typeInfo = MEMORY_TYPES.find(t => t.value === m.type)
                        return (
                            <Card key={m.id} className="group">
                                <CardContent className="p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                                                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${typeInfo?.color || 'bg-gray-100 text-gray-600'}`}>
                                                    {m.type}
                                                </span>
                                                <span className="text-sm font-medium">{m.title}</span>
                                                <span className="text-[10px] text-muted-foreground font-mono">{m.project_id.slice(0, 8)}</span>
                                            </div>
                                            <p className="text-xs text-muted-foreground">{m.content}</p>
                                            <div className="flex items-center gap-4 mt-2 text-[10px] text-muted-foreground">
                                                {m.tags && m.tags.length > 0 && (
                                                    <span className="flex items-center gap-0.5"><Tag className="h-3 w-3" />{m.tags.join(', ')}</span>
                                                )}
                                                <span className="flex items-center gap-0.5"><Hash className="h-3 w-3" />used {m.use_count}x</span>
                                                <span className="flex items-center gap-0.5"><Clock className="h-3 w-3" />{m.created_at?.slice(0, 10)}</span>
                                            </div>
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="opacity-0 group-hover:opacity-100 transition-opacity h-7 w-7 p-0 text-muted-foreground hover:text-destructive shrink-0"
                                            onClick={() => deleteMutation.mutate({ projectId: m.project_id, memoryId: m.id })}
                                            disabled={deleteMutation.isPending}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
