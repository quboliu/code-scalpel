'use client'

import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'

/** 缩放范围（世界坐标系下 G6 的 zoom 比例）。 */
export const ZOOM_MIN = 0.05
export const ZOOM_MAX = 4

type Props = {
    /** 当前 zoom（来自 GraphRenderer 的 onViewportChange） */
    zoom: number
    /** 设置 zoom 的绝对值（调用方接到后调 graphRenderer.zoomTo） */
    onZoom: (zoom: number) => void
    disabled?: boolean
    locale?: string
}

const clamp = (z: number) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z))
/** +/− 按钮每次走的滑块单位（≈ 1.3× 缩放）。用滑块单位而非缩放倍数，连点能稳定累加。 */
const SLIDER_STEP = 6

/** zoom ↔ 滑块位置（0–100）用对数映射，缩放手感更线性。 */
function zoomToSlider(zoom: number): number {
    const z = clamp(zoom)
    return (Math.log(z / ZOOM_MIN) / Math.log(ZOOM_MAX / ZOOM_MIN)) * 100
}
function sliderToZoom(slider: number): number {
    const t = Math.max(0, Math.min(100, slider)) / 100
    return clamp(ZOOM_MIN * Math.pow(ZOOM_MAX / ZOOM_MIN, t))
}

/**
 * 缩放控件条：[−] [==可拖动滑块==] [+]
 * 不依赖鼠标滚轮 / 触控板手势，纯按钮 + 滑块驱动 graph.zoomTo()。
 */
export function ZoomControl({ zoom, onZoom, disabled = false, locale = 'en' }: Props) {
    const zh = locale === 'zh'
    // 滑块用本地 state 作为渲染源：拖动时同步更新本地值，避免"受控 input + 异步
    // zoom prop 滞后"导致 React 把 DOM value 重置回旧值（会引发缩放弹回）。
    // zoom prop 从外部变化（滚轮 / +- 按钮）时由 useEffect 同步进来。
    const [sliderVal, setSliderVal] = useState(() => zoomToSlider(zoom))
    // ref 与 sliderVal 同步：让 +/− 连点能基于"最新值"累加，不被 React 渲染批处理吃掉
    const sliderValRef = useRef(sliderVal)
    sliderValRef.current = sliderVal
    useEffect(() => { setSliderVal(zoomToSlider(zoom)) }, [zoom])
    const pct = Math.round(zoom * 100)

    // +/− 都基于本地 sliderValRef 步进 —— 连点能累加，不受 zoom prop 异步滞后 / 渲染批处理影响
    const stepSlider = (delta: number) => {
        const next = Math.max(0, Math.min(100, sliderValRef.current + delta))
        sliderValRef.current = next
        setSliderVal(next)
        onZoom(sliderToZoom(next))
    }

    return (
        <div
            className="inline-flex items-center gap-2 rounded-md border border-border bg-card/95 px-2 py-1 shadow-sm backdrop-blur"
            role="group"
            aria-label={zh ? '缩放控制' : 'Zoom control'}
        >
            <button
                type="button"
                disabled={disabled || sliderVal <= 0.5}
                onClick={() => stepSlider(-SLIDER_STEP)}
                title={zh ? '缩小' : 'Zoom out'}
                className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
            >
                <Minus className="h-3.5 w-3.5" />
            </button>

            <input
                type="range"
                min={0}
                max={100}
                step={0.5}
                value={sliderVal}
                disabled={disabled}
                onChange={(e) => {
                    const v = Number(e.target.value)
                    setSliderVal(v)               // 本地立即更新，杜绝受控回弹
                    onZoom(sliderToZoom(v))
                }}
                className="h-1 w-28 cursor-pointer appearance-none rounded-full bg-muted accent-blue-500 disabled:opacity-40"
                title={zh ? `当前缩放 ${pct}%` : `Zoom ${pct}%`}
                aria-label={zh ? '缩放滑块' : 'Zoom slider'}
            />

            <button
                type="button"
                disabled={disabled || sliderVal >= 99.5}
                onClick={() => stepSlider(SLIDER_STEP)}
                title={zh ? '放大' : 'Zoom in'}
                className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
            >
                <Plus className="h-3.5 w-3.5" />
            </button>

            <span className="min-w-[34px] text-right font-mono text-[10px] tabular-nums text-muted-foreground">
                {pct}%
            </span>
        </div>
    )
}
