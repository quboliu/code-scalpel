'use client'

import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Brain, CheckCircle2, Clock, Hash, Loader2, Search, ShieldCheck, Trash2 } from 'lucide-react'
import { api, type AgentMemoryEntry, type MemoryKind, type MemoryScope, type MemorySource } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'

type ScopeFilter = MemoryScope | 'all'
type KindFilter = MemoryKind | 'all'
type SourceFilter = MemorySource | 'all'

const SCOPES: { value: ScopeFilter; label: string }[] = [
    { value: 'all', label: '全部 scope' },
    { value: 'project', label: '项目' },
    { value: 'user', label: '用户' },
]

const KINDS: { value: KindFilter; label: string }[] = [
    { value: 'all', label: '全部 kind' },
    { value: 'conclusion', label: 'conclusion' },
    { value: 'insight', label: 'insight' },
    { value: 'correction', label: 'correction' },
    { value: 'preference', label: 'preference' },
    { value: 'note', label: 'note' },
]

const SOURCES: { value: SourceFilter; label: string }[] = [
    { value: 'all', label: '全部来源' },
    { value: 'auto', label: 'auto' },
    { value: 'confirmed', label: 'confirmed' },
]

export default function MemoryPage() {
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all')
    const [kindFilter, setKindFilter] = useState<KindFilter>('all')
    const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all')

    const { data, isLoading } = useQuery({
        queryKey: ['tack-memory-all'],
        queryFn: () => api.agent.listAllMemories({ limit: 300 }),
    })

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ['tack-memory-all'] })

    const promoteMutation = useMutation({
        mutationFn: (memoryId: string) => api.agent.promoteMemory(memoryId),
        onSuccess: () => {
            invalidate()
            toast.success('已升格为 confirmed')
        },
        onError: () => toast.error('升格失败'),
    })

    const deleteMutation = useMutation({
        mutationFn: (memoryId: string) => api.agent.deleteAnyMemory(memoryId),
        onSuccess: () => {
            invalidate()
            toast.success('记忆已删除')
        },
        onError: () => toast.error('删除失败'),
    })

    const memories = useMemo(() => data?.memories ?? [], [data?.memories])
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        return memories.filter((m) => {
            const scope = m.scope ?? (m.project_id ? 'project' : 'user')
            const kind = m.kind ?? 'note'
            const source = m.source ?? 'auto'
            if (scopeFilter !== 'all' && scope !== scopeFilter) return false
            if (kindFilter !== 'all' && kind !== kindFilter) return false
            if (sourceFilter !== 'all' && source !== sourceFilter) return false
            if (!q) return true
            return [m.title, m.content, m.project_id ?? '', kind].some((value) => value.toLowerCase().includes(q))
        })
    }, [kindFilter, memories, scopeFilter, search, sourceFilter])

    const counts = useMemo(() => {
        return memories.reduce(
            (acc, m) => {
                acc.total += 1
                if ((m.source ?? 'auto') === 'confirmed') acc.confirmed += 1
                if ((m.kind ?? 'note') === 'conclusion') acc.conclusion += 1
                return acc
            },
            { total: 0, confirmed: 0, conclusion: 0 },
        )
    }, [memories])

    return (
        <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
                <Stat label="总记忆" value={counts.total} icon={<Brain className="h-4 w-4" />} />
                <Stat label="confirmed" value={counts.confirmed} icon={<ShieldCheck className="h-4 w-4" />} />
                <Stat label="conclusion" value={counts.conclusion} icon={<CheckCircle2 className="h-4 w-4" />} />
            </div>

            <div className="flex flex-col gap-2 rounded-md border border-border bg-card p-3 md:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        placeholder="搜索标题、内容、项目 ID 或 kind"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        className="pl-9"
                    />
                </div>
                <FilterSelect value={scopeFilter} onChange={(value) => setScopeFilter(value as ScopeFilter)} options={SCOPES} />
                <FilterSelect value={kindFilter} onChange={(value) => setKindFilter(value as KindFilter)} options={KINDS} />
                <FilterSelect value={sourceFilter} onChange={(value) => setSourceFilter(value as SourceFilter)} options={SOURCES} />
            </div>

            {isLoading ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" /> 加载中...
                </div>
            ) : filtered.length === 0 ? (
                <div className="py-14 text-center text-sm text-muted-foreground">
                    <Brain className="mx-auto mb-3 h-10 w-10 opacity-30" />
                    暂无匹配记忆
                </div>
            ) : (
                <div className="space-y-2">
                    {filtered.map((memory) => (
                        <MemoryRow
                            key={memory.id}
                            memory={memory}
                            promoting={promoteMutation.isPending}
                            deleting={deleteMutation.isPending}
                            onPromote={() => promoteMutation.mutate(memory.id)}
                            onDelete={() => deleteMutation.mutate(memory.id)}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}

function Stat({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
    return (
        <div className="rounded-md border border-border bg-card p-4">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>{label}</span>
                {icon}
            </div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{value}</div>
        </div>
    )
}

function FilterSelect({
    value,
    onChange,
    options,
}: {
    value: string
    onChange: (value: string) => void
    options: { value: string; label: string }[]
}) {
    return (
        <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground"
        >
            {options.map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
    )
}

function MemoryRow({
    memory,
    promoting,
    deleting,
    onPromote,
    onDelete,
}: {
    memory: AgentMemoryEntry
    promoting: boolean
    deleting: boolean
    onPromote: () => void
    onDelete: () => void
}) {
    const scope = memory.scope ?? (memory.project_id ? 'project' : 'user')
    const kind = memory.kind ?? 'note'
    const source = memory.source ?? 'auto'
    return (
        <Card className="group">
            <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                            <Badge variant={scope === 'project' ? 'default' : 'secondary'} className="text-[10px]">
                                {scope}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                                {kind}
                            </Badge>
                            <Badge variant={source === 'confirmed' ? 'default' : 'secondary'} className="text-[10px]">
                                {source}
                            </Badge>
                            <span className="truncate text-sm font-medium text-foreground">{memory.title}</span>
                        </div>
                        <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">{memory.content}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-4 text-[10px] text-muted-foreground">
                            {memory.project_id && <span className="font-mono">{memory.project_id.slice(0, 8)}</span>}
                            <span className="flex items-center gap-1">
                                <Hash className="h-3 w-3" />
                                used {memory.use_count}
                            </span>
                            <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {(memory.created_at || '').slice(0, 10)}
                            </span>
                        </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                        {source !== 'confirmed' && (
                            <Button variant="outline" size="sm" onClick={onPromote} disabled={promoting}>
                                <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                                升格
                            </Button>
                        )}
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                            onClick={onDelete}
                            disabled={deleting}
                        >
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}
