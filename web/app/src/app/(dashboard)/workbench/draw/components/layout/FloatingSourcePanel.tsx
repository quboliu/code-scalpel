'use client'

import { useState } from 'react'
import { Check, Copy, Pin, X } from 'lucide-react'
import { CodeEditorPanel } from '@/app/(dashboard)/workbench/draw/components/CodeEditorPanel'
import { getEngine } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'
import type { RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'

type Props = {
    engineId: RegisteredEngineId
    /** 实时 source，由 useEngine 持有；Canvas 拖动 → 序列化回写会立刻反映到这里。 */
    source: string
    onClose: () => void
}

/**
 * 浮动 Source 查看器 —— canvas 类引擎（excalidraw / drawio）专用。
 *
 *  canvas 引擎的 source 是序列化 JSON/XML，由画布交互生成，不是给人手改的，
 *  故此浮窗改为**只读**查看（看 + 复制），不再写回。code 引擎的源码编辑已收进
 *  CanvasArea 的三态切换条（Preview / Source / Split）。
 *
 *  • 单向只读：Canvas 改 → 浮窗 Monaco 立刻显示新序列化内容
 *  • 头部：引擎标题 + Read-only 徽标 + Copy + X
 */
export function FloatingSourcePanel({ engineId, source, onClose }: Props) {
    const [copied, setCopied] = useState(false)
    const adapter = getEngine(engineId)
    const engineLabel = adapter?.name ?? engineId

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(source)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
        } catch {
            /* 浏览器禁了 clipboard 就静默 */
        }
    }

    return (
        <div className="fixed bottom-4 right-4 z-50 flex h-[420px] w-[520px] flex-col overflow-hidden rounded-xl border border-border/60 bg-background shadow-float">
            <div className="flex h-11 items-center gap-2 border-b border-border/60 bg-muted/30 px-3">
                <Pin size={13} className="text-muted-foreground" />
                <span className="text-sm font-medium">{engineLabel} Source</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    Read-only
                </span>
                <div className="ml-auto flex items-center gap-1">
                    <button
                        type="button"
                        aria-label="复制"
                        onClick={handleCopy}
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        {copied ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                    <button
                        type="button"
                        aria-label="关闭"
                        onClick={onClose}
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <X size={14} />
                    </button>
                </div>
            </div>

            <div className="min-h-0 flex-1">
                <CodeEditorPanel
                    value={source}
                    language={adapter?.monacoLanguage ?? 'plaintext'}
                    onChange={() => {}}
                    readOnly
                    showHeader={false}
                />
            </div>
        </div>
    )
}
