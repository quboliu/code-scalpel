'use client'

import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'

interface EditorPaddingControlProps {
    value: number
    onChange: (next: number) => void
    min?: number
    max?: number
    step?: number
    defaultValue?: number
}

/**
 * task 202605242300-space-editor-padding-control
 *
 * Toolbar control letting users tune the markdown editor's horizontal
 * padding live. The value drives the `--space-editor-pad-x` CSS variable
 * injected at SpaceShell's <section> root, so every descendant editor
 * that opts in (via `paddingInline: var(--space-editor-pad-x, ...)`)
 * updates in the same frame.
 *
 * The popover panel uses a native <input type="range"> rather than a
 * radix slider — no new npm dependency, and native range works fine
 * for a single numeric scrubber.
 */
export function EditorPaddingControl({
    value,
    onChange,
    min = 0,
    // task 202605242335: 80 太紧用户反馈拉到上限仍嫌小，调到 300。
    // 1440 屏单侧 300px 后剩 840px，仍是舒适阅读宽度；step 改 4 更顺滑。
    max = 300,
    step = 4,
    // task 202605242345-space-padding-default-160: 100 → 160（用户偏好）
    defaultValue = 160,
}: EditorPaddingControlProps) {
    const [open, setOpen] = useState(false)
    const containerRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        if (!open) return
        const handleClickOutside = (event: MouseEvent) => {
            if (!containerRef.current) return
            if (!containerRef.current.contains(event.target as Node)) {
                setOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [open])

    return (
        <div ref={containerRef} className="relative">
            <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setOpen((prev) => !prev)}
                className="h-7 px-2 text-xs"
                title="调整编辑器水平边距"
            >
                边距 {value}px
            </Button>
            {open ? (
                <div className="absolute right-0 top-full z-50 mt-1 flex w-72 items-center gap-3 rounded-md border border-border bg-background p-3 shadow-md">
                    <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={value}
                        onChange={(event) => onChange(Number(event.target.value))}
                        className="flex-1 cursor-pointer"
                    />
                    <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
                        {value}px
                    </span>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => onChange(defaultValue)}
                    >
                        重置
                    </Button>
                </div>
            ) : null}
        </div>
    )
}
