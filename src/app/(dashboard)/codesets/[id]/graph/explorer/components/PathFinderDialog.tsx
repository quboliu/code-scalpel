'use client'

import { useState } from 'react'
import { Loader2, Route, X } from 'lucide-react'
import { useTranslations } from 'next-intl'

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
    const t = useTranslations('graph')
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
            .catch((err: unknown) => setError(err instanceof Error ? err.message : t('pathFailed')))
            .finally(() => setLoading(false))
    }

    return (
        <div className="absolute right-3 top-14 z-20 w-[360px] rounded-xl border border-gray-200 bg-white shadow-lg" data-testid="pathfinder-dialog">
            <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-950">
                    <Route className="h-3.5 w-3.5" /> {t('pathTitle')}
                </span>
                <button type="button" onClick={onClose} aria-label={t('pathClose')} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>
            <div className="space-y-2 p-3">
                <SlotRow label={t('pathFromLabel')} slot={from} emptyHint={t('pathSlotEmpty')} />
                <SlotRow label={t('pathToLabel')} slot={to} emptyHint={t('pathSlotEmpty')} />
                <div className="flex items-center gap-2 text-xs text-gray-600">
                    <span>{t('pathMaxDepth')}</span>
                    <select value={maxDepth} onChange={(event) => setMaxDepth(Number(event.target.value))} className="h-7 rounded-md border border-gray-200 bg-gray-50 px-1.5 text-xs">
                        {[2, 4, 6, 8, 10].map((depth) => (
                            <option key={depth} value={depth}>{depth}</option>
                        ))}
                    </select>
                    <Button type="button" size="sm" className="ml-auto h-7 px-3 text-xs" disabled={!from || !to || loading} onClick={run} data-testid="pathfinder-run">
                        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : t('pathRun')}
                    </Button>
                </div>
                <p className="text-[11px] text-gray-400">{t('pathHint')}</p>
                {error ? <p className="rounded-md border border-red-100 bg-red-50 px-2 py-1.5 text-[11px] text-red-700">{error}</p> : null}
                {paths ? (
                    paths.length === 0 ? (
                        <p className="rounded-md border border-dashed border-gray-200 px-2 py-4 text-center text-xs text-gray-500">{t('pathNoPaths')}</p>
                    ) : (
                        <div className="max-h-[280px] space-y-1.5 overflow-y-auto">
                            {truncated ? <p className="text-[10px] text-amber-600">{t('pathTruncated')}</p> : null}
                            {paths.map((path, index) => (
                                <button
                                    key={index}
                                    type="button"
                                    onClick={() => onMergePath(path.nodes.map((node) => node.element_id).filter(Boolean))}
                                    className={cn(
                                        'w-full rounded-lg border px-2 py-1.5 text-left text-[11px] transition-colors hover:border-gray-400',
                                        index === 0 ? 'border-emerald-300 bg-emerald-50/60' : 'border-gray-200 bg-white',
                                    )}
                                    title={t('pathMergeTitle')}
                                >
                                    <span className="font-mono text-[10px] text-gray-400">
                                        {index === 0 ? `${t('pathShortestTag')} · ` : ''}{t('pathDepthTag', { depth: path.depth })} · {path.edge_types.join(' → ')}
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

function SlotRow({ label, slot, emptyHint }: { label: string; slot: PathSlot | null; emptyHint: string }) {
    return (
        <div className="flex items-center gap-2 text-xs">
            <span className="w-8 shrink-0 text-gray-400">{label}</span>
            <span className={cn('min-w-0 flex-1 truncate rounded-md border px-2 py-1', slot ? 'border-gray-200 bg-gray-50 text-gray-800' : 'border-dashed border-gray-200 text-gray-400')}>
                {slot?.label || emptyHint}
            </span>
        </div>
    )
}
