'use client'

/**
 * Cody 外壳几何 / 拖拽 / 缩放 / 出仓收仓动画（从 Cody.tsx 拆出）。
 *
 * position(x/y motionValue) + size(width/height) 在 inline/bar/panel/fullscreen
 * 四形态间的 spring 动画迁移、拖拽记忆、bar/panel 手动缩放、滚轮隔离全部收在这里。
 * 此几何模型是防回收残影的核心（见 docs/adr/0009 已修复项；spike v3 验证）——
 * 拆分只挪代码位置，逻辑与依赖数组保持原样。
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useMotionValue, useDragControls, animate } from 'motion/react'
import type { CodyForm, CodyLaunchAnchor } from '@/stores/useCodyStore'

const PERCH = { left: 210, top: 12 } // navbar 左区，让开「Code Scalpel」品牌字（实测 brand right≈183，留 ~27px gap）
const INLINE_SIZE = 40
const BAR_WIDTH = 640
const PANEL_WIDTH = 640
const PANEL_HEIGHT = 560
const BAR_HEIGHT = 64
const MIN_BAR_WIDTH = 360
const MIN_PANEL_WIDTH = 360
const MIN_PANEL_HEIGHT = 320
const VIEWPORT_PADDING = 8
const SHEET_PADDING = 12
export const SHELL = { type: 'spring', stiffness: 360, damping: 32, mass: 0.85 } as const

const clamp = (v: number, min: number, max: number) => {
    if (max <= min) return max
    return Math.max(min, Math.min(max, v))
}

interface CodyShellSize {
    barWidth: number
    panelWidth: number
    panelHeight: number
}

interface UseCodyShellParams {
    form: CodyForm
    launchAnchor: CodyLaunchAnchor | null
    position: { x: number; y: number } | null
    size: CodyShellSize | null
    setPosition: (pos: { x: number; y: number }) => void
    setSize: (size: Partial<CodyShellSize>) => void
    /** bar 态是否已有引用/命令 chip——影响 bar 目标高度（挂了 chip 需要多一行）。 */
    hasComposerContext: boolean
}

export function useCodyShell({ form, launchAnchor, position, size, setPosition, setSize, hasComposerContext }: UseCodyShellParams) {
    const isInline = form === 'inline'
    const isBar = form === 'bar'
    const isPanel = form === 'panel'
    const isFull = form === 'fullscreen'
    const open = !isInline

    const [flying, setFlying] = useState(false)
    const [vp, setVp] = useState({ w: 1280, h: 800 })
    const [isResizingBar, setIsResizingBar] = useState(false)
    const [isResizingPanel, setIsResizingPanel] = useState(false)
    const isNarrow = vp.w < 768
    const draggable = (isBar || isPanel) && !isNarrow
    const isResizing = isResizingBar || isResizingPanel

    const x = useMotionValue(PERCH.left)
    const y = useMotionValue(PERCH.top)
    // 初始尺寸必须用 inline 尺寸（初始 form 恒为 'inline'）：若用 BAR_WIDTH，
    // 每次挂载（跨 layout 切换会 remount Cody）shell 从 640→40 收缩，居中的栖木
    // 鹦鹉随之从右往左滑出一条轨迹（已修 bug）。
    const shellWidth = useMotionValue(INLINE_SIZE)
    const shellHeight = useMotionValue(INLINE_SIZE)
    const dragControls = useDragControls()
    const shellRef = useRef<HTMLDivElement>(null)
    const flightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const previousFormRef = useRef(form)

    const inlineAnchor = launchAnchor ?? { left: PERCH.left, top: PERCH.top }

    const flightBeat = useCallback(() => {
        if (flightTimerRef.current) clearTimeout(flightTimerRef.current)
        setFlying(true)
        flightTimerRef.current = setTimeout(() => {
            setFlying(false)
            flightTimerRef.current = null
        }, 650)
    }, [])

    // 视口尺寸
    useEffect(() => {
        const u = () => setVp({ w: window.innerWidth, h: window.innerHeight })
        u()
        window.addEventListener('resize', u)
        return () => window.removeEventListener('resize', u)
    }, [])

    // 滚动隔离：鼠标在 Cody 外壳上滚轮时，不让后面页面跟着滚（无论悬浮/全屏）。
    // 指针下若有能消化此方向滚动的内部可滚区则放行；否则（无可滚区/已到边界）preventDefault
    // 阻止页面滚。非 passive 监听才能 preventDefault；只在 Cody 上拦截，非模态不受影响。
    useEffect(() => {
        if (!open) return
        const shell = shellRef.current
        if (!shell) return
        const onWheel = (e: WheelEvent) => {
            let el = e.target as HTMLElement | null
            while (el && el !== shell) {
                const style = window.getComputedStyle(el)
                const scrollableY =
                    (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
                    el.scrollHeight > el.clientHeight
                if (scrollableY) {
                    const atTop = el.scrollTop <= 0
                    const atBottom = Math.ceil(el.scrollTop + el.clientHeight) >= el.scrollHeight
                    if ((e.deltaY < 0 && !atTop) || (e.deltaY > 0 && !atBottom)) return // 内部可滚区消化
                    break // 该可滚区已到此方向边界 → 阻止页面滚
                }
                el = el.parentElement
            }
            e.preventDefault()
        }
        shell.addEventListener('wheel', onWheel, { passive: false })
        return () => shell.removeEventListener('wheel', onWheel)
    }, [open])

    // 目标几何（含 position 记忆 + 视口 clamp）
    const barMaxWidth = Math.max(VIEWPORT_PADDING * 2, vp.w - VIEWPORT_PADDING * 2)
    const panelMaxWidth = Math.max(VIEWPORT_PADDING * 2, vp.w - VIEWPORT_PADDING * 2)
    const panelMaxHeight = Math.max(VIEWPORT_PADDING * 2, vp.h - VIEWPORT_PADDING * 2)

    const clampBarWidth = (width: number) => clamp(width, MIN_BAR_WIDTH, barMaxWidth)
    const clampPanelWidth = (width: number) => clamp(width, MIN_PANEL_WIDTH, panelMaxWidth)
    const clampPanelHeight = (height: number) => clamp(height, MIN_PANEL_HEIGHT, panelMaxHeight)

    const barTargetWidth = clampBarWidth(size?.barWidth ?? BAR_WIDTH)
    const panelTargetWidth = clampPanelWidth(size?.panelWidth ?? PANEL_WIDTH)
    const panelTargetHeight = clampPanelHeight(size?.panelHeight ?? PANEL_HEIGHT)
    const barTargetHeight = hasComposerContext ? 104 : BAR_HEIGHT

    const targetWidth =
        isFull ? vp.w : isInline ? INLINE_SIZE : isNarrow && isBar ? vp.w - SHEET_PADDING * 2 : isNarrow && isPanel ? vp.w - SHEET_PADDING * 2 : isBar ? barTargetWidth : panelTargetWidth
    const targetHeight =
        isFull ? vp.h : isInline ? INLINE_SIZE : isNarrow && isBar ? barTargetHeight : isNarrow && isPanel ? Math.min(panelTargetHeight, vp.h * 0.72) : isBar
            ? barTargetHeight
            : panelTargetHeight
    const centerX = Math.round((vp.w - targetWidth) / 2)
    const centerY = Math.round(vp.h * 0.16)
    const baseFx =
        isFull ? 0 : isInline ? inlineAnchor.left : isNarrow && (isBar || isPanel) ? SHEET_PADDING : clamp(position?.x ?? centerX, VIEWPORT_PADDING, Math.max(VIEWPORT_PADDING, vp.w - targetWidth - VIEWPORT_PADDING))
    const baseFy =
        isFull ? 0 : isInline
            ? inlineAnchor.top
            : isNarrow && (isBar || isPanel)
              ? vp.h - targetHeight - SHEET_PADDING
              : clamp(position?.y ?? centerY, VIEWPORT_PADDING, Math.max(VIEWPORT_PADDING, vp.h - targetHeight - VIEWPORT_PADDING))
    const flightToOpen = flying && !isInline
    const motionWidth = flying ? INLINE_SIZE : targetWidth
    const motionHeight = flying ? INLINE_SIZE : targetHeight
    const motionX = flightToOpen ? Math.round((vp.w - INLINE_SIZE) / 2) : baseFx
    const motionY = flightToOpen ? centerY : baseFy

    useLayoutEffect(() => {
        const previousForm = previousFormRef.current
        if (previousForm === 'inline' && !isInline) {
            x.set(inlineAnchor.left)
            y.set(inlineAnchor.top)
            shellWidth.set(INLINE_SIZE)
            shellHeight.set(INLINE_SIZE)
            flightBeat()
        }
        if (isInline && !flying) {
            x.set(inlineAnchor.left)
            y.set(inlineAnchor.top)
            shellWidth.set(INLINE_SIZE)
            shellHeight.set(INLINE_SIZE)
        }
        previousFormRef.current = form
    }, [flightBeat, flying, form, inlineAnchor.left, inlineAnchor.top, isInline, shellHeight, shellWidth, x, y])

    // form / 视口变化 → 命令式 animate x/y 到锚点（drag 写同一对 x/y）
    useEffect(() => {
        const cx = animate(x, motionX, SHELL)
        const cy = animate(y, motionY, SHELL)
        const cw = isResizing ? null : animate(shellWidth, motionWidth, SHELL)
        const ch = isResizing ? null : animate(shellHeight, motionHeight, SHELL)
        return () => {
            cx.stop()
            cy.stop()
            cw?.stop()
            ch?.stop()
        }
    }, [form, vp.w, vp.h, motionX, motionY, motionWidth, motionHeight, isResizing, x, y, shellWidth, shellHeight])

    const startDrag = (e: ReactPointerEvent) => {
        if (!draggable) return
        const t = e.target as HTMLElement
        if (t.closest('input, button, kbd, textarea')) return
        dragControls.start(e)
    }

    const onBarResizePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!isBar) return
        e.preventDefault()
        e.stopPropagation()

        const startW = shellWidth.get()
        const startX = e.clientX
        const target = e.currentTarget

        if ('setPointerCapture' in target) target.setPointerCapture(e.pointerId)
        setIsResizingBar(true)

        const onPointerMove = (ev: PointerEvent) => {
            shellWidth.set(clampBarWidth(startW + (ev.clientX - startX)))
        }

        const onPointerEnd = () => {
            window.removeEventListener('pointermove', onPointerMove)
            window.removeEventListener('pointerup', onPointerEnd)
            window.removeEventListener('pointercancel', onPointerEnd)
            if ('releasePointerCapture' in target && target.hasPointerCapture?.(e.pointerId)) {
                target.releasePointerCapture(e.pointerId)
            }
            const finalWidth = clampBarWidth(shellWidth.get())
            shellWidth.set(finalWidth)
            setSize({ barWidth: finalWidth })
            setIsResizingBar(false)
        }

        window.addEventListener('pointermove', onPointerMove)
        window.addEventListener('pointerup', onPointerEnd, { once: true })
        window.addEventListener('pointercancel', onPointerEnd, { once: true })
    }

    const onPanelResizePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!isPanel) return
        e.preventDefault()
        e.stopPropagation()

        const startW = shellWidth.get()
        const startH = shellHeight.get()
        const startX = e.clientX
        const startY = e.clientY
        const target = e.currentTarget

        if ('setPointerCapture' in target) target.setPointerCapture(e.pointerId)
        setIsResizingPanel(true)

        const onPointerMove = (ev: PointerEvent) => {
            shellWidth.set(clampPanelWidth(startW + (ev.clientX - startX)))
            shellHeight.set(clampPanelHeight(startH + (ev.clientY - startY)))
        }

        const onPointerEnd = () => {
            window.removeEventListener('pointermove', onPointerMove)
            window.removeEventListener('pointerup', onPointerEnd)
            window.removeEventListener('pointercancel', onPointerEnd)
            if ('releasePointerCapture' in target && target.hasPointerCapture?.(e.pointerId)) {
                target.releasePointerCapture(e.pointerId)
            }
            const nextWidth = clampPanelWidth(shellWidth.get())
            const nextHeight = clampPanelHeight(shellHeight.get())
            shellWidth.set(nextWidth)
            shellHeight.set(nextHeight)
            setSize({ panelWidth: nextWidth, panelHeight: nextHeight })
            setIsResizingPanel(false)
        }

        window.addEventListener('pointermove', onPointerMove)
        window.addEventListener('pointerup', onPointerEnd, { once: true })
        window.addEventListener('pointercancel', onPointerEnd, { once: true })
    }

    const onDragEnd = () => {
        setPosition({ x: x.get(), y: y.get() })
    }

    return {
        vp,
        isNarrow,
        open,
        flying,
        flightBeat,
        shellRef,
        x,
        y,
        shellWidth,
        shellHeight,
        dragControls,
        draggable,
        startDrag,
        onBarResizePointerDown,
        onPanelResizePointerDown,
        onDragEnd,
    }
}
