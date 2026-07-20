'use client'

import * as React from 'react'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export interface ResponsivePaneDrawerProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    title: React.ReactNode
    description?: React.ReactNode
    /** 抽屉方向：left/right 为定宽全高侧抽，bottom 为移动端宽屏底抽。缺省 right。 */
    side?: 'left' | 'right' | 'bottom'
    children: React.ReactNode
    className?: string
}

// 只覆盖 ui/dialog 居中弹层的定位/尺寸/圆角类（cn/twMerge 后者优先）；
// overlay、ESC、focus trap、focus return、关闭按钮全部复用 Dialog 原实现，不手写。
const SIDE_CLASSES = {
    left: 'left-0 top-0 h-full w-80 max-w-[85vw] translate-x-0 translate-y-0 sm:rounded-none',
    right: 'left-auto right-0 top-0 h-full w-80 max-w-[85vw] translate-x-0 translate-y-0 sm:rounded-none',
    bottom: 'left-0 right-0 top-auto bottom-0 w-full max-w-none max-h-[85vh] translate-x-0 translate-y-0 rounded-t-xl sm:rounded-none sm:rounded-t-xl',
} as const

// 进出动画方向：不新增 slide/zoom utility 与基类竞争，改为对 DialogContent.style 内联写
// tailwindcss-animate 的 CSS 变量（inline specificity 确定覆盖基类 utility 设定的同名变量）。
type DrawerAnimationVars = React.CSSProperties &
    Record<
        | '--tw-enter-translate-x'
        | '--tw-enter-translate-y'
        | '--tw-enter-scale'
        | '--tw-exit-translate-x'
        | '--tw-exit-translate-y'
        | '--tw-exit-scale',
        string
    >

const SIDE_ANIMATION_VARS: Record<NonNullable<ResponsivePaneDrawerProps['side']>, DrawerAnimationVars> = {
    left: {
        '--tw-enter-translate-x': '-100%',
        '--tw-enter-translate-y': '0',
        '--tw-enter-scale': '1',
        '--tw-exit-translate-x': '-100%',
        '--tw-exit-translate-y': '0',
        '--tw-exit-scale': '1',
    },
    right: {
        '--tw-enter-translate-x': '100%',
        '--tw-enter-translate-y': '0',
        '--tw-enter-scale': '1',
        '--tw-exit-translate-x': '100%',
        '--tw-exit-translate-y': '0',
        '--tw-exit-scale': '1',
    },
    bottom: {
        '--tw-enter-translate-x': '0',
        '--tw-enter-translate-y': '100%',
        '--tw-enter-scale': '1',
        '--tw-exit-translate-x': '0',
        '--tw-exit-translate-y': '100%',
        '--tw-exit-scale': '1',
    },
}

export function ResponsivePaneDrawer({
    open,
    onOpenChange,
    title,
    description,
    side = 'right',
    children,
    className,
}: ResponsivePaneDrawerProps) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={cn(
                    'flex flex-col gap-0 p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                    'motion-reduce:data-[state=open]:animate-none motion-reduce:data-[state=closed]:animate-none motion-reduce:duration-0',
                    SIDE_CLASSES[side],
                    className
                )}
                style={SIDE_ANIMATION_VARS[side]}
                // 无 description 时显式声明 aria-describedby=undefined（Radix 认可的「无描述」写法），避免 dev 警告。
                {...(description === undefined ? { 'aria-describedby': undefined } : {})}
            >
                <DialogHeader className="space-y-1 border-b px-4 py-3 pr-12 text-left">
                    <DialogTitle>{title}</DialogTitle>
                    {description !== undefined && <DialogDescription>{description}</DialogDescription>}
                </DialogHeader>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
            </DialogContent>
        </Dialog>
    )
}
