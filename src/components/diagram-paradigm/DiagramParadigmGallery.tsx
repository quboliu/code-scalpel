'use client'

import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { GitFork, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { api, type DiagramParadigmListItem } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuthStore } from '@/stores/useAuthStore'
import { DiagramParadigmCard, isDiagramParadigmPublished } from './DiagramParadigmCard'
import { ENGINES } from './EngineBadge'

const ENGINE_OPTIONS = ['', ...ENGINES] as const

export function DiagramParadigmGallery({
    onCreate,
    onOpen,
    onFork,
    forkingId,
}: {
    onCreate: () => void
    onOpen: (paradigmId: string) => void
    onFork: (paradigm: DiagramParadigmListItem) => void
    forkingId: string | null
}) {
    const queryClient = useQueryClient()
    const currentUserId = useAuthStore((s) => s.user?.id)
    const [search, setSearch] = useState('')
    const [engineFilter, setEngineFilter] = useState('')
    const [publishingId, setPublishingId] = useState<string | null>(null)

    const paradigmsQuery = useQuery({
        queryKey: ['diagram-paradigms'],
        queryFn: () => api.diagramParadigms.list(),
    })

    const paradigms = useMemo(() => paradigmsQuery.data?.paradigms ?? [], [paradigmsQuery.data?.paradigms])
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        return paradigms.filter((p) => {
            const matchEngine = !engineFilter || p.engine === engineFilter
            const matchSearch =
                !q ||
                p.name.toLowerCase().includes(q) ||
                p.slug.toLowerCase().includes(q) ||
                (p.description ?? '').toLowerCase().includes(q)
            return matchEngine && matchSearch
        })
    }, [paradigms, search, engineFilter])

    const togglePublish = async (paradigm: DiagramParadigmListItem) => {
        if (publishingId) return
        const isPublished = isDiagramParadigmPublished(paradigm)
        setPublishingId(paradigm.id)
        try {
            if (isPublished) {
                await api.diagramParadigms.unpublish(paradigm.id)
                toast.success(`已撤回「${paradigm.name}」`)
            } else {
                await api.diagramParadigms.publish(paradigm.id)
                toast.success(`已发布「${paradigm.name}」`)
            }
            queryClient.invalidateQueries({ queryKey: ['diagram-paradigms'] })
            queryClient.invalidateQueries({ queryKey: ['diagram-paradigm', paradigm.id] })
        } catch (err) {
            toast.error(err instanceof Error ? err.message : '发布状态更新失败')
        } finally {
            setPublishingId(null)
        }
    }

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[180px] max-w-md flex-1">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="搜索图范式名称、slug 或描述"
                        className="h-9 rounded-full bg-muted/40 pl-9"
                    />
                </div>
                <select
                    value={engineFilter}
                    onChange={(e) => setEngineFilter(e.target.value)}
                    className="h-9 rounded-md border border-border bg-background px-2 text-sm focus:border-primary focus:outline-none"
                >
                    <option value="">全部引擎</option>
                    {ENGINE_OPTIONS.filter(Boolean).map((e) => (
                        <option key={e} value={e}>{e}</option>
                    ))}
                </select>
                <Badge variant="outline" className="shrink-0">{paradigms.length} 份图范式</Badge>
                <Button type="button" size="sm" onClick={onCreate} className="shrink-0 gap-1.5">
                    <Plus className="h-3.5 w-3.5" />
                    新建图范式
                </Button>
            </div>

            {paradigmsQuery.isLoading ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {[0, 1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-[200px] rounded-xl" />
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-12 text-center">
                    <GitFork className="mx-auto h-10 w-10 text-muted-foreground/40" />
                    <p className="mt-3 text-sm text-muted-foreground">
                        {search.trim() || engineFilter
                            ? `没有匹配的图范式`
                            : '还没有图范式'}
                    </p>
                    <Button type="button" size="sm" onClick={onCreate} className="mt-4 gap-1.5">
                        <Plus className="h-3.5 w-3.5" />
                        新建图范式
                    </Button>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((p) => (
                        <DiagramParadigmCard
                            key={p.id}
                            paradigm={p}
                            onOpen={() => onOpen(p.id)}
                            onFork={p.visibility === 'public' ? () => onFork(p) : undefined}
                            isForking={forkingId === p.id}
                            canPublish={Boolean(currentUserId && p.owner_id === currentUserId)}
                            isPublishing={publishingId === p.id}
                            onTogglePublish={() => togglePublish(p)}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}
