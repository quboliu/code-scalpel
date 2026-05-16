'use client'

// 顶部 Layer 切换条——参考原型截图里的 "Layers (8) | Types & Entities Layer | ..." 条
import { Layers } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type LayerDef } from '../../_lib/v2/layerDetector'

interface LayerTabsProps {
    layers: Array<{ layer: LayerDef; nodeCount: number }>
    activeLayerId: string | null
    onChange: (layerId: string | null) => void
    locale: string
}

export function LayerTabs({ layers, activeLayerId, onChange, locale }: LayerTabsProps) {
    const isZh = locale === 'zh'
    if (layers.length === 0) return null

    return (
        <div className="flex items-center gap-1 border-b border-border/30 bg-card/40 px-3 py-1.5 overflow-x-auto">
            <div className="flex shrink-0 items-center gap-1.5 pr-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Layers className="h-3 w-3" />
                <span>{isZh ? `层 (${layers.length})` : `Layers (${layers.length})`}</span>
            </div>
            <Tab
                active={activeLayerId === null}
                label={isZh ? '总览' : 'Overview'}
                onClick={() => onChange(null)}
            />
            {layers.map(({ layer, nodeCount }) => (
                <Tab
                    key={layer.id}
                    active={activeLayerId === layer.id}
                    label={layer.name}
                    accent={layer.accent}
                    count={nodeCount}
                    onClick={() => onChange(layer.id)}
                />
            ))}
        </div>
    )
}

function Tab({
    active,
    label,
    accent,
    count,
    onClick,
}: {
    active: boolean
    label: string
    accent?: string
    count?: number
    onClick: () => void
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'group inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors',
                active
                    ? 'bg-card text-foreground border border-border/60'
                    : 'text-muted-foreground hover:text-foreground hover:bg-card/60',
            )}
        >
            {accent && (
                <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: accent, opacity: active ? 1 : 0.5 }}
                    aria-hidden
                />
            )}
            <span className="whitespace-nowrap">{label}</span>
            {count != null && (
                <span className="font-mono text-[10px] text-muted-foreground/70">{count}</span>
            )}
        </button>
    )
}
