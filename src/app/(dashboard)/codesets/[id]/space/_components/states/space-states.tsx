import { AlertCircle, Loader2, RefreshCcw } from 'lucide-react'

export function SpaceLoadingState({ label = '加载中…' }: { label?: string }) {
    return (
        <div className="flex h-full items-center justify-center bg-background">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {label}
            </div>
        </div>
    )
}

export function SpaceErrorState({
    title,
    message,
    onRetry,
}: {
    title: string
    message: string
    onRetry?: () => void
}) {
    return (
        <div className="flex h-full flex-col items-center justify-center gap-2 bg-background p-6 text-sm">
            <AlertCircle className="h-6 w-6 text-destructive" />
            <div className="text-center">
                <p className="font-semibold">{title}</p>
                <p className="mt-1 text-muted-foreground">{message}</p>
            </div>
            {onRetry ? (
                <button
                    type="button"
                    className="mt-2 inline-flex items-center gap-1 rounded border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted"
                    onClick={onRetry}
                >
                    <RefreshCcw className="h-3.5 w-3.5" />
                    重试
                </button>
            ) : null}
        </div>
    )
}

export function SpaceEmptyState({ title = '未选择文件', message = '请从左侧文件树选择或新建文件' }) {
    return (
        <div className="flex h-full flex-col items-center justify-center gap-2 bg-background text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">{title}</p>
            <p>{message}</p>
        </div>
    )
}

export function SpaceReadonlyTip() {
    return (
        <div className="rounded-md border border-amber-300/70 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
            只读预览
        </div>
    )
}
