'use client'

import { NODE_TYPE_STYLES, EDGE_TYPE_STYLES } from '../_lib/types'

export function GraphLegend() {
    return (
        <div className="absolute bottom-3 left-3 flex flex-col gap-1.5 rounded-lg border bg-card/90 px-3 py-2 shadow-sm backdrop-blur-sm">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {Object.entries(NODE_TYPE_STYLES).map(([key, style]) => (
                    <div key={key} className="flex items-center gap-1.5">
                        <span
                            className={`inline-block h-2.5 w-2.5 shrink-0 ${style.shape === 'rect' ? 'rounded-sm' : style.shape === 'diamond' ? 'rotate-45 rounded-[1px]' : 'rounded-full'}`}
                            style={{ backgroundColor: style.color }}
                        />
                        <span className="text-[10px] text-muted-foreground">{style.label}</span>
                    </div>
                ))}
            </div>
            <div className="flex items-center gap-x-4 border-t pt-1.5">
                {Object.entries(EDGE_TYPE_STYLES).map(([key, style]) => (
                    <div key={key} className="flex items-center gap-1.5">
                        <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: style.color, borderStyle: style.dash ? 'dashed' : 'solid' }} />
                        <span className="text-[10px] text-muted-foreground">{style.label}</span>
                    </div>
                ))}
            </div>
        </div>
    )
}
