'use client'

import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCcw } from 'lucide-react'

export type ErrorBoundaryLabels = {
    title: string
    description: string
    retry: string
    detailPrefix?: string
}

type ErrorBoundaryProps = {
    children: ReactNode
    labels?: ErrorBoundaryLabels
    testId?: string
    className?: string
    resetKeys?: readonly unknown[]
    onError?: (error: Error, info: ErrorInfo) => void
    onReset?: () => void
}

type ErrorBoundaryState = {
    error: Error | null
}

const FALLBACK_LABELS: Record<'en' | 'zh', ErrorBoundaryLabels> = {
    en: {
        title: 'This view failed to render',
        description: 'The rest of the page is still available. Retry this view or switch context.',
        retry: 'Retry',
        detailPrefix: 'Error',
    },
    zh: {
        title: '当前视图渲染失败',
        description: '页面其它区域仍可继续使用。可重试当前视图或切换上下文。',
        retry: '重试',
        detailPrefix: '错误',
    },
}

function fallbackLabels() {
    if (typeof document !== 'undefined' && document.documentElement.lang.toLowerCase().startsWith('zh')) {
        return FALLBACK_LABELS.zh
    }
    return FALLBACK_LABELS.en
}

function resetKeysChanged(prev?: readonly unknown[], next?: readonly unknown[]) {
    if (prev === next) return false
    if (!prev || !next) return true
    if (prev.length !== next.length) return true
    return prev.some((value, index) => !Object.is(value, next[index]))
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
    state: ErrorBoundaryState = { error: null }

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return { error }
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('[ErrorBoundary]', error, info.componentStack)
        this.props.onError?.(error, info)
    }

    componentDidUpdate(prevProps: ErrorBoundaryProps) {
        if (this.state.error && resetKeysChanged(prevProps.resetKeys, this.props.resetKeys)) {
            this.reset()
        }
    }

    private reset = () => {
        this.props.onReset?.()
        this.setState({ error: null })
    }

    render() {
        const { children, className = '', testId = 'error-boundary-fallback' } = this.props
        const { error } = this.state

        if (!error) return children

        const labels = this.props.labels ?? fallbackLabels()
        const detail = process.env.NODE_ENV !== 'production' ? error.message : ''

        return (
            <div
                role="alert"
                data-testid={testId}
                className={`flex min-h-[220px] w-full items-center justify-center bg-background p-6 ${className}`}
            >
                <div className="max-w-md rounded-lg border border-border bg-card p-5 text-center shadow-sm">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h2 className="mt-3 text-base font-semibold text-foreground">{labels.title}</h2>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{labels.description}</p>
                    {detail ? (
                        <p className="mt-2 break-words rounded-md bg-muted px-3 py-2 text-left font-mono text-xs text-muted-foreground">
                            {labels.detailPrefix ?? 'Error'}: {detail}
                        </p>
                    ) : null}
                    <button
                        type="button"
                        onClick={this.reset}
                        data-testid={`${testId}-retry`}
                        className="mt-4 inline-flex h-9 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                        <RefreshCcw className="h-4 w-4" aria-hidden="true" />
                        {labels.retry}
                    </button>
                </div>
            </div>
        )
    }
}
