'use client'

import { useMemo } from 'react'
import { Clock, X, Loader2, Plus, Minus, Edit3 } from 'lucide-react'
import type { AnalysisSnapshot, SnapshotDiff } from '@/lib/api'

type Props = {
    snapshots: AnalysisSnapshot[]
    /** Index in `snapshots` for the "from" baseline; defaults oldest */
    fromIndex: number
    /** Index in `snapshots` for the "to" point; defaults newest */
    toIndex: number
    onChangeFrom: (idx: number) => void
    onChangeTo: (idx: number) => void
    diff: SnapshotDiff | null
    diffLoading: boolean
    diffError: string | null
    onClose: () => void
    locale: string
}

/**
 * "时间维度" 滑块（原型 §10）：
 *   两点 snapshot 选择（from/to）+ 触发后端 diff 接口；
 *   渲染添加 / 删除 / 修改 三类条目数量与节选列表。
 *
 * 当前实现：
 *   - snapshots 来自 graph.analysis.snapshots（已存在）
 *   - diff 来自 graph.analysis.snapshotDiff（M7-A 新增）
 *   - 不主动高亮画布节点（diff 返回的是 entity.id，与 G6 节点 id 不直接对应）
 *     未来可加 entity_id → node_id 反查后高亮
 */
export function TimelineSlider({
    snapshots, fromIndex, toIndex, onChangeFrom, onChangeTo,
    diff, diffLoading, diffError,
    onClose, locale,
}: Props) {
    const zh = locale === 'zh'
    const sorted = useMemo(() => {
        // 接口返回按 version DESC；时间轴按 ASC 显示更直觉
        return [...snapshots].sort((a, b) => a.version - b.version)
    }, [snapshots])

    if (sorted.length === 0) {
        return (
            <div className="absolute bottom-3 left-1/2 z-20 w-[480px] -translate-x-1/2 rounded-lg border bg-card p-3 shadow-lg">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                        <Clock className="h-4 w-4 text-blue-500" />
                        {zh ? '时间维度' : 'Timeline'}
                    </div>
                    <button type="button" onClick={onClose} className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                    {zh
                        ? '暂无快照。重新解析一次（任一次 analyze）会写入新的 :Snapshot 节点；之后回到这里查看。'
                        : 'No snapshots yet. Re-run analyze once to seed a :Snapshot; then come back.'}
                </div>
            </div>
        )
    }

    const fromSnap = sorted[Math.min(Math.max(fromIndex, 0), sorted.length - 1)]
    const toSnap = sorted[Math.min(Math.max(toIndex, 0), sorted.length - 1)]

    const addedN = diff?.added?.length ?? 0
    const removedN = diff?.removed?.length ?? 0
    const modifiedN = diff?.modified?.length ?? 0

    return (
        <div className="absolute bottom-3 left-1/2 z-20 w-[520px] -translate-x-1/2 rounded-lg border bg-card shadow-lg">
            <div className="flex items-center justify-between border-b px-3 py-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                    <Clock className="h-4 w-4 text-blue-500" />
                    {zh ? '时间维度' : 'Timeline'}
                    <span className="text-[10px] font-normal text-muted-foreground">
                        {sorted.length} {zh ? '个快照' : 'snapshots'}
                    </span>
                </div>
                <button type="button" onClick={onClose} className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>

            <div className="grid grid-cols-2 gap-3 px-3 py-2">
                <SnapPicker
                    label={zh ? '起点' : 'From'}
                    snapshots={sorted}
                    index={fromIndex}
                    onChange={onChangeFrom}
                    snap={fromSnap}
                    locale={locale}
                />
                <SnapPicker
                    label={zh ? '终点' : 'To'}
                    snapshots={sorted}
                    index={toIndex}
                    onChange={onChangeTo}
                    snap={toSnap}
                    locale={locale}
                />
            </div>

            <div className="border-t px-3 py-2">
                {diffLoading && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        {zh ? '比对中…' : 'Computing diff…'}
                    </div>
                )}
                {diffError && !diffLoading && (
                    <div className="text-xs text-destructive">{diffError}</div>
                )}
                {diff && !diffLoading && (
                    <>
                        <div className="flex items-center gap-3 text-xs">
                            <Stat icon={<Plus className="h-3 w-3 text-emerald-500" />} label={zh ? '新增' : 'Added'} count={addedN} />
                            <Stat icon={<Minus className="h-3 w-3 text-rose-500" />} label={zh ? '删除' : 'Removed'} count={removedN} />
                            <Stat icon={<Edit3 className="h-3 w-3 text-amber-500" />} label={zh ? '修改' : 'Modified'} count={modifiedN} />
                        </div>
                        {addedN + removedN + modifiedN === 0 && (
                            <div className="mt-2 text-[11px] italic text-muted-foreground">
                                {zh ? '两个快照之间没有结构性变化。' : 'No structural changes between these two snapshots.'}
                            </div>
                        )}
                        {(addedN > 0 || removedN > 0 || modifiedN > 0) && (
                            <div className="mt-2 max-h-32 overflow-y-auto rounded border bg-background px-2 py-1 text-[11px]">
                                {(diff.added ?? []).slice(0, 5).map(e => (
                                    <DiffRow key={`add-${e.entity_id}`} prefix="+" color="text-emerald-600" entry={e} />
                                ))}
                                {(diff.removed ?? []).slice(0, 5).map(e => (
                                    <DiffRow key={`rem-${e.entity_id}`} prefix="−" color="text-rose-600" entry={e} />
                                ))}
                                {(diff.modified ?? []).slice(0, 5).map(e => (
                                    <DiffRow key={`mod-${e.entity_id}`} prefix="~" color="text-amber-600" entry={e} />
                                ))}
                                {(addedN + removedN + modifiedN) > 15 && (
                                    <div className="pt-1 text-[10px] italic text-muted-foreground">
                                        {zh ? `还有 ${addedN + removedN + modifiedN - 15} 条…` : `… ${addedN + removedN + modifiedN - 15} more`}
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}

function SnapPicker({ label, snapshots, index, onChange, snap, locale }: {
    label: string
    snapshots: AnalysisSnapshot[]
    index: number
    onChange: (idx: number) => void
    snap: AnalysisSnapshot
    locale: string
}) {
    return (
        <div className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
            <input
                type="range"
                min={0}
                max={snapshots.length - 1}
                step={1}
                value={index}
                onChange={e => onChange(Number(e.target.value))}
                className="h-1 w-full cursor-pointer appearance-none rounded-full bg-muted accent-blue-500"
            />
            <div className="text-[10px] text-foreground">
                v{snap.version}
                {snap.label && <span className="ml-1 text-muted-foreground">· {snap.label}</span>}
            </div>
            <div className="text-[10px] text-muted-foreground">
                {new Date(snap.created_at).toLocaleString(locale === 'zh' ? 'zh-CN' : undefined)}
            </div>
        </div>
    )
}

function Stat({ icon, label, count }: { icon: React.ReactNode; label: string; count: number }) {
    return (
        <span className="inline-flex items-center gap-1 rounded bg-background px-1.5 py-0.5">
            {icon}
            <b>{count}</b>
            <span className="text-muted-foreground">{label}</span>
        </span>
    )
}

function DiffRow({ prefix, color, entry }: { prefix: string; color: string; entry: { name: string; kind: string; file?: string } }) {
    return (
        <div className={`flex items-baseline gap-2 truncate ${color}`}>
            <span className="font-mono text-[10px] font-bold">{prefix}</span>
            <span className="truncate font-medium">{entry.name}</span>
            <span className="shrink-0 text-[9px] uppercase text-muted-foreground">{entry.kind}</span>
            {entry.file && <span className="truncate text-[9px] text-muted-foreground">{entry.file.split('/').pop()}</span>}
        </div>
    )
}
