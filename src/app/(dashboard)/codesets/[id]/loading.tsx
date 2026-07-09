export default function CodesetDetailLoading() {
    return (
        <div className="flex flex-1 flex-col gap-4 bg-background p-6" data-testid="codeset-detail-loading">
            <div className="h-6 w-48 animate-pulse rounded bg-muted" />
            <div className="grid gap-4 md:grid-cols-3">
                <div className="h-32 animate-pulse rounded-lg border border-border bg-muted/40" />
                <div className="h-32 animate-pulse rounded-lg border border-border bg-muted/40" />
                <div className="h-32 animate-pulse rounded-lg border border-border bg-muted/40" />
            </div>
            <div className="min-h-[320px] flex-1 animate-pulse rounded-lg border border-border bg-muted/30" />
        </div>
    )
}
