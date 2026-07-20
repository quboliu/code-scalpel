import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { NotFoundRecovery } from './_components/not-found-recovery'

export default async function NotFound() {
    const t = await getTranslations('common.errorBoundary')

    return (
        <main className="flex min-h-screen items-center justify-center bg-background p-6" data-testid="app-not-found">
            <section className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">404</p>
                <h1 className="mt-3 text-xl font-semibold text-foreground">{t('notFoundTitle')}</h1>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{t('notFoundDescription')}</p>
                <NotFoundRecovery />
                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
                    <Link
                        href="/codesets"
                        data-testid="app-not-found-codesets"
                        className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow transition-colors hover:bg-primary/90 sm:w-auto"
                    >
                        {t('backToCodesets')}
                    </Link>
                    <Link
                        href="/"
                        data-testid="app-not-found-home"
                        className="inline-flex min-h-11 w-full items-center justify-center rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground sm:w-auto"
                    >
                        {t('backHome')}
                    </Link>
                </div>
            </section>
        </main>
    )
}
