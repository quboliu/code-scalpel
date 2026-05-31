'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { Eye, FileCode2, Pen } from 'lucide-react'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'

// CM6 触碰 DOM，必须 ssr:false
const MarkdownLiveEditor = dynamic(
    () => import('@/components/doc-collection/MarkdownLiveEditor').then((m) => m.MarkdownLiveEditor),
    { ssr: false, loading: () => <div className="p-6 text-sm text-neutral-400">加载编辑器…</div> },
)

/**
 * 文档主区（IA-1 主角，S-2）。
 *
 * 承载 Obsidian 式四档视图中的三档常态视图：
 *   - live    ：边打边渲染（CM6 + 装饰层，S-1）
 *   - source  ：裸 markdown（CM6 无装饰）
 *   - reading ：只读完整渲染（复用 MarkdownView，支持图表）
 * 第四档 diff（Proposal 在途的评审视图）由 S-5 接入，此处先留占位。
 */

export type CanvasViewMode = 'live' | 'source' | 'reading'

export interface DocCanvasProps {
    value: string
    onChange: (value: string) => void
    readOnly?: boolean
    /** 受控视图模式；不传则内部自管。 */
    mode?: CanvasViewMode
    onModeChange?: (mode: CanvasViewMode) => void
}

const VIEW_TABS: Array<{ key: CanvasViewMode; label: string; icon: typeof Pen }> = [
    { key: 'live', label: 'Live Preview', icon: Pen },
    { key: 'source', label: 'Source', icon: FileCode2 },
    { key: 'reading', label: 'Reading', icon: Eye },
]

export function DocCanvas({ value, onChange, readOnly = false, mode, onModeChange }: DocCanvasProps) {
    const [internalMode, setInternalMode] = useState<CanvasViewMode>('live')
    const activeMode = mode ?? internalMode
    const setMode = (m: CanvasViewMode) => {
        setInternalMode(m)
        onModeChange?.(m)
    }

    return (
        <div className="flex h-full flex-col">
            {/* 视图模式切换条 */}
            <div className="flex items-center justify-end gap-1 border-b border-black/[0.06] px-3 py-2">
                <div className="inline-flex overflow-hidden rounded-lg border border-black/10 text-xs">
                    {VIEW_TABS.map(({ key, label, icon: Icon }) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setMode(key)}
                            className={
                                key === activeMode
                                    ? 'inline-flex items-center gap-1.5 bg-neutral-900 px-3 py-1.5 font-medium text-white'
                                    : 'inline-flex items-center gap-1.5 bg-white px-3 py-1.5 text-neutral-500 hover:bg-neutral-50'
                            }
                        >
                            <Icon className="h-3.5 w-3.5" />
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* 画布主体：限定行宽、居中、书感留白 */}
            <div className="min-h-0 flex-1 overflow-auto">
                <div className="mx-auto h-full max-w-3xl px-2">
                    {activeMode === 'reading' ? (
                        <div className="py-6">
                            <MarkdownView markdown={value} theme="things" />
                        </div>
                    ) : (
                        <MarkdownLiveEditor
                            value={value}
                            onChange={onChange}
                            mode={activeMode === 'source' ? 'source' : 'live'}
                            readOnly={readOnly}
                            className="h-full w-full"
                        />
                    )}
                </div>
            </div>
        </div>
    )
}

export default DocCanvas
