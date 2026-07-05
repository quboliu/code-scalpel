'use client'

import { useState } from 'react'
import { Loader2, Route, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { api, type GraphExplorerPath } from '@/lib/api'
import { cn } from '@/lib/utils'

export interface PathSlot {
    id: string
    label: string
}

interface PathFinderDialogProps {
    projectId: string
    from: PathSlot | null
    to: PathSlot | null
    onClose: () => void
    onMergePath: (elementIds: string[]) => void
}

// 路径查找：全路径按深度升序（首条即最短路），右键菜单设起终点。
export function PathFinderDialog({ projectId, from, to, onClose, onMergePath }: PathFinderDialogProps) {
    const [maxDepth, setMaxDepth] = useState(6)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [paths, setPaths] = useState<GraphExplorerPath[] | null>(null)
    const [truncated, setTruncated] = useState(false)

    const run = () => {
        if (!from || !to) return
        setLoading(true)
        setError(null)
        api.graph
            .allPaths(projectId, { from: from.id, to: to.id, maxDepth, limit: 20 })
            .then((data) => {
                setPaths(data.paths)
                setTruncated(data.truncated)
            })
            .catch((err: unknown) => setError(err instanceof Error ? err.message : '路径查找失败'))
            .finally(() => setLoading(false))
    }

    return (
        <div className="absolute right-3 top-14 z-20 w-[360px] rounded-xl border border-gray-200 bg-white shadow-lg" data-testid="pathfinder-dialog">
            <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-950">
                    <Route className="h-3.5 w-3.5" /> 路径查找
                </span>
                <button type="button" onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>
            <div className="space-y-2 p-3">
                <SlotRow label="起点" slot={from} />
                <SlotRow label="终点" slot={to} />
                <div className="flex items-center gap-2 text-xs text-gray-600">
                    <span>最大深度</span>
                    <select value={maxDepth} onChange={(event) => setMaxDepth(Number(event.target.value))} className="h-7 rounded-md border border-gray-200 bg-gray-50 px-1.5 text-xs">
                        {[2, 4, 6, 8, 10].map((depth) => (
                            <option key={depth} value={depth}>{depth}</option>
                        ))}
                    </select>
                    <Button type="button" size="sm" className="ml-auto h-7 px-3 text-xs" disabled={!from || !to || loading} onClick={run} data-testid="pathfinder-run">
                        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : '查找'}
                    </Button>
                </div>
                <p className="text-[11px] text-gray-400">在画布节点上右键选「设为路径起点/终点」。首条结果即最短路径。</p>
                {error ? <p className="rounded-md border border-red-100 bg-red-50 px-2 py-1.5 text-[11px] text-red-700">{error}</p> : null}
                {paths ? (
                    paths.length === 0 ? (
                        <p className="rounded-md border border-dashed border-gray-200 px-2 py-4 text-center text-xs text-gray-500">两点间在该深度内无路径。</p>
                    ) : (
                        <div className="max-h-[280px] space-y-1.5 overflow-y-auto">
                            {truncated ? <p className="text-[10px] text-amber-600">结果已按上限截断。</p> : null}
                            {paths.map((path, index) => (
                                <button
                                    key={index}
                                    type="button"
                                    onClick={() => onMergePath(path.nodes.map((node) => node.element_id).filter(Boolean))}
                                    className={cn(
                                        'w-full rounded-lg border px-2 py-1.5 text-left text-[11px] transition-colors hover:border-gray-400',
                                        index === 0 ? 'border-emerald-300 bg-emerald-50/60' : 'border-gray-200 bg-white',
                                    )}
                                    title="点击把该路径合并上图"
                                >
                                    <span className="font-mono text-[10px] text-gray-400">
                                        {index === 0 ? '最短 · ' : ''}深度 {path.depth} · {path.edge_types.join(' → ')}
                                    </span>
                                    <span className="mt-0.5 block truncate text-gray-800">{path.nodes.map((node) => node.name).join(' → ')}</span>
                                </button>
                            ))}
                        </div>
                    )
                ) : null}
            </div>
        </div>
    )
}

function SlotRow({ label, slot }: { label: string; slot: PathSlot | null }) {
    return (
        <div className="flex items-center gap-2 text-xs">
            <span className="w-8 shrink-0 text-gray-400">{label}</span>
            <span className={cn('min-w-0 flex-1 truncate rounded-md border px-2 py-1', slot ? 'border-gray-200 bg-gray-50 text-gray-800' : 'border-dashed border-gray-200 text-gray-400')}>
                {slot?.label || '右键画布节点选择'}
            </span>
        </div>
    )
}
