'use client'

import { useEffect } from 'react'
import { AlertTriangle, RefreshCcw } from 'lucide-react'
import { useTranslations } from 'next-intl'

export default function DashboardError({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    const t = useTranslations('common.errorBoundary')

    useEffect(() => {
        console.error('[dashboard-error]', error)
    }, [error])

    return (
        <main className="flex min-h-[60vh] items-center justify-center bg-background p-6" data-testid="dashboard-route-error">
            <section className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center shadow-sm">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                    <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </div>
                <h1 className="mt-4 text-lg font-semibold text-foreground">{t('routeTitle')}</h1>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{t('routeDescription')}</p>
                {error.digest ? (
                    <p className="mt-3 font-mono text-xs text-muted-foreground">{t('digest', { digest: error.digest })}</p>
                ) : null}
                <button
                    type="button"
                    onClick={reset}
                    data-testid="dashboard-route-error-retry"
                    className="mt-5 inline-flex h-9 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                    <RefreshCcw className="h-4 w-4" aria-hidden="true" />
                    {t('retry')}
                </button>
            </section>
        </main>
    )
}
