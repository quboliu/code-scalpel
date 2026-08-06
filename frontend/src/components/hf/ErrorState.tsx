'use client'

import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface ErrorStateProps {
    title: string
    description?: string
    /** 只渲染可安全归一化的内容：string 原样、Error 取 message；其余类型一律忽略，绝不渲染 stack 或任意对象。 */
    error?: unknown
    onRetry?: () => void
    /** page = 独立卡片态；inline = 紧凑嵌入态。 */
    variant?: 'page' | 'inline'
    /** 重试按钮文案（默认 "Retry"，页面按当前语言传入）。 */
    retryLabel?: string
}

function normalizeErrorMessage(error: unknown): string | undefined {
    if (typeof error === 'string') return error
    if (error instanceof Error) return error.message
    return undefined
}

// 统一的错误态组件。错误面固定 role="alert"；仅当传入 onRetry 时渲染可键盘达的重试按钮。
export function ErrorState({ title, description, error, onRetry, variant = 'page', retryLabel = 'Retry' }: ErrorStateProps) {
    const errorMessage = normalizeErrorMessage(error)
    const inline = variant === 'inline'
    return (
        <div
            role="alert"
            className={cn(
                'rounded-lg border bg-background',
                inline ? 'flex items-center gap-2 px-3 py-2 text-sm' : 'flex flex-col items-center gap-3 p-8 text-center shadow-sm'
            )}
        >
            <AlertCircle aria-hidden="true" className={cn('shrink-0 text-destructive', inline ? 'h-4 w-4' : 'h-8 w-8')} />
            <div className={inline ? 'min-w-0 flex-1' : undefined}>
                <p className={inline ? 'font-medium' : 'text-lg font-semibold'}>{title}</p>
                {description ? <p className={cn('text-muted-foreground', inline ? 'text-xs' : 'mt-1 text-sm')}>{description}</p> : null}
                {errorMessage ? <p className={cn('break-words text-muted-foreground/80', inline ? 'text-xs' : 'mt-1 text-xs')}>{errorMessage}</p> : null}
            </div>
            {onRetry ? (
                <Button type="button" variant="outline" size={inline ? 'sm' : 'md'} onClick={onRetry} className={inline ? 'shrink-0' : 'mt-2'}>
                    {retryLabel}
                </Button>
            ) : null}
        </div>
    )
}
