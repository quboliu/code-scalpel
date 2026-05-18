'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, RotateCcw, X } from 'lucide-react'
import { CodeEditorPanel } from '@/app/(dashboard)/draw/components/CodeEditorPanel'
import { getEngine } from '@/app/(dashboard)/draw/lib/engines/registry'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/lib/engines/registry'

type Props = {
    engineId: RegisteredEngineId
    source: string
    onApply: (next: string) => void
    onClose: () => void
}

/**
 * 浮动 Source 编辑器 —— 视觉对齐 ai-draw-nexus（右下角浮窗）。
 *
 * 顶 header：`<Engine> Source` 标题 + Copy + X 双 icon
 * 中央：Monaco 源码（draft 模式，未 Apply 时不影响主 Canvas）
 * 底部右：Reset / Apply 双按钮
 *
 * 点 Apply 才把改动写回 setSource → 触发主 Canvas 重渲染。
 * 这跟对方一致：「试错改源码」与「应用到画布」解耦，避免连续输入抖动。
 */
export function FloatingSourcePanel({ engineId, source, onApply, onClose }: Props) {
    const [draft, setDraft] = useState(source)
    const [copied, setCopied] = useState(false)
    const adapter = getEngine(engineId)
    const engineLabel = adapter?.name ?? engineId

    // 外部 source 变了（例如 chat 重新生成）→ 同步 draft，除非用户已有未保存改动
    useEffect(() => {
        setDraft(source)
    }, [source])

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(draft)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
        } catch {
            /* 容错：浏览器禁了 clipboard 就静默 */
        }
    }

    return (
        <div className="fixed bottom-4 right-4 z-50 flex h-[360px] w-[460px] flex-col overflow-hidden rounded-xl border border-border/60 bg-background shadow-float">
            <div className="flex h-11 items-center gap-2 border-b border-border/60 bg-muted/30 px-3">
                <span className="text-sm font-medium">{engineLabel} Source</span>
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
                    value={draft}
                    language={adapter?.monacoLanguage ?? 'plaintext'}
                    onChange={setDraft}
                />
            </div>

            <div className="flex h-12 items-center justify-end gap-2 border-t border-border/60 bg-muted/30 px-3">
                <button
                    type="button"
                    onClick={() => setDraft(source)}
                    disabled={draft === source}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
                >
                    <RotateCcw size={13} />
                    Reset
                </button>
                <button
                    type="button"
                    onClick={() => onApply(draft)}
                    disabled={draft === source}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                    Apply
                </button>
            </div>
        </div>
    )
}
