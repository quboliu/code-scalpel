'use client'

import { useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { ENGINE_REGISTRY, REGISTERED_ENGINE_IDS, type RegisteredEngineId } from '../lib/engines/registry'

// 当前引擎色彩（沿用 TopToolbar 的 ENGINE_CHIP 配色，让下拉触发器一眼认出当前引擎）。
const ENGINE_ICON_COLOR: Record<RegisteredEngineId, string> = {
    mermaid: 'text-neutral-600',
    plantuml: 'text-neutral-600',
    graphviz: 'text-neutral-600',
    d2: 'text-neutral-600',
    markmap: 'text-neutral-600',
    excalidraw: 'text-neutral-600',
    drawio: 'text-neutral-600',
}

/**
 * 引擎选择器 —— 分组下拉（代码引擎 / 画布引擎）。
 *
 * 原为一整排 7 个 pill 按钮，占满画布工具栏、视觉过重且窄屏被裁。改为单个下拉触发器
 * （当前引擎彩色图标 + 名称 + chevron），点开按 adapter.kind 分组列出。轻量手写下拉，
 * 与 ExportMenu 同一交互模式（open + 全屏遮罩关闭 + 绝对定位面板）。
 */
export function EngineSelector({
    value,
    onChange,
}: {
    value: RegisteredEngineId
    onChange: (next: RegisteredEngineId) => void
}) {
    const { t } = useI18n()
    const [open, setOpen] = useState(false)

    const current = ENGINE_REGISTRY[value]
    const CurrentIcon = current.icon

    const codeIds = REGISTERED_ENGINE_IDS.filter((id) => ENGINE_REGISTRY[id].kind === 'code')
    const canvasIds = REGISTERED_ENGINE_IDS.filter((id) => ENGINE_REGISTRY[id].kind === 'canvas')

    const renderGroup = (label: string, ids: RegisteredEngineId[]) => (
        <div className="p-1">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                {label}
            </div>
            {ids.map((id) => {
                const adapter = ENGINE_REGISTRY[id]
                const Icon = adapter.icon
                const active = id === value
                return (
                    <button
                        key={id}
                        type="button"
                        onClick={() => {
                            onChange(id)
                            setOpen(false)
                        }}
                        className={cn(
                            'flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs transition-colors',
                            active ? 'bg-neutral-100 text-neutral-950' : 'hover:bg-neutral-50',
                        )}
                    >
                        <Icon className={cn('h-3.5 w-3.5 shrink-0', ENGINE_ICON_COLOR[id])} />
                        <span className="flex-1 text-left">{adapter.name}</span>
                        {active ? <Check className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> : null}
                    </button>
                )
            })}
        </div>
    )

    return (
        <div className="relative shrink-0">
            <button
                type="button"
                aria-label={t('workbench.draw.engine.label')}
                onClick={() => setOpen((v) => !v)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-2.5 text-xs font-medium text-neutral-800 transition-colors hover:bg-neutral-50"
            >
                <CurrentIcon className={cn('h-3.5 w-3.5', ENGINE_ICON_COLOR[value])} />
                <span>{current.name}</span>
                <ChevronDown className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform', open && 'rotate-180')} />
            </button>

            {open ? (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
                    <div className="absolute left-0 top-full z-50 mt-1 w-48 rounded-xl border border-black/[0.08] bg-white shadow-md">
                        {renderGroup(t('workbench.draw.engine.codeGroup'), codeIds)}
                        <div className="h-px bg-black/[0.06]" />
                        {renderGroup(t('workbench.draw.engine.canvasGroup'), canvasIds)}
                    </div>
                </>
            ) : null}
        </div>
    )
}
