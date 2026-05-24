'use client'

import { useState } from 'react'
import { Check, Copy, Pin, X } from 'lucide-react'
import { CodeEditorPanel } from '@/app/(dashboard)/workbench/draw/components/CodeEditorPanel'
import { getEngine } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'
import type { RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'

type Props = {
    engineId: RegisteredEngineId
    /** 实时 source，由 useEngine 持有；任何一方（AI / Monaco / Canvas 拖动）改都会
     *  反映到这里。 */
    source: string
    /** 实时写回；Monaco 编辑 → 立刻 setSource → Canvas 重渲染（双向绑定 B/A 路）。 */
    onChange: (next: string) => void
    onClose: () => void
}

/**
 * 浮动 Source 编辑器 —— 视觉对齐 ai-draw-nexus。
 *
 *  • 实时双向同步：
 *    - AI / Canvas 改 source → 浮窗 Monaco 立刻显示新内容
 *    - 用户在浮窗 Monaco 改 → setSource → Canvas / AI 立刻看到
 *  • Pin：默认 pin 住（关闭只能点 X）；user 切引擎 / 发 chat 不会关闭它
 *  • 头部：Pin 标识 + 引擎标题 + Copy + X
 *  • 不再 draft + Apply 模式（之前为了防抖加的，但 user 要求实时）
 */
export function FloatingSourcePanel({ engineId, source, onChange, onClose }: Props) {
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
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                    Live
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
                    onChange={onChange}
                />
            </div>
        </div>
    )
}
