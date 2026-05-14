'use client'

import { Button } from '@/components/ui/button'
import { ALL_ZOOM_LEVELS, ZOOM_LEVEL_META, type ZoomLevel } from '../_lib/zoomLevels'

type Props = {
    value: ZoomLevel
    onChange: (level: ZoomLevel) => void
    disabled?: boolean
    /** 紧凑模式：只显示 emoji，hover 出 tooltip。默认 false。 */
    compact?: boolean
    locale?: string
}

/**
 * "代码城市地图" 三档缩放切换器：City / District / Building。
 * 与原型 §1 + §7 对齐；UI 上呈现为三按钮 pill group。
 */
export function ZoomLevelSwitcher({ value, onChange, disabled = false, compact = false, locale = 'en' }: Props) {
    return (
        <div
            role="radiogroup"
            aria-label={locale === 'zh' ? '缩放档位' : 'Zoom level'}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card p-0.5"
        >
            {ALL_ZOOM_LEVELS.map(level => {
                const meta = ZOOM_LEVEL_META[level]
                const active = level === value
                const title = `${meta.emoji} ${meta.label} (${meta.mapAnalogue}) — ${meta.description}`
                return (
                    <Button
                        key={level}
                        type="button"
                        size="sm"
                        variant={active ? 'primary' : 'ghost'}
                        disabled={disabled}
                        aria-checked={active}
                        role="radio"
                        title={title}
                        className="h-7 px-2 text-xs font-medium"
                        onClick={() => { if (!active) onChange(level) }}
                    >
                        <span className="mr-1" aria-hidden="true">{meta.emoji}</span>
                        {!compact && <span>{meta.label}</span>}
                    </Button>
                )
            })}
        </div>
    )
}
