export default function CodesetGraphLoading() {
    return (
        <div className="flex h-full min-h-[520px] flex-1 flex-col bg-background" data-testid="codeset-graph-loading">
            <div className="flex h-12 items-center gap-3 border-b border-border px-4">
                <div className="h-4 w-28 animate-pulse rounded bg-muted" />
                <div className="h-4 w-20 animate-pulse rounded bg-muted/70" />
                <div className="h-4 w-20 animate-pulse rounded bg-muted/70" />
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-[280px_1fr] gap-0">
                <aside className="border-r border-border p-4">
                    <div className="h-8 animate-pulse rounded bg-muted" />
                    <div className="mt-4 space-y-2">
                        {Array.from({ length: 7 }).map((_, index) => (
                            <div key={index} className="h-5 animate-pulse rounded bg-muted/60" />
                        ))}
                    </div>
                </aside>
                <main className="relative overflow-hidden p-6">
                    <div className="absolute inset-6 animate-pulse rounded-lg border border-border bg-muted/30" />
                </main>
            </div>
        </div>
    )
}
