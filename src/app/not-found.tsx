import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

export default async function NotFound() {
    const t = await getTranslations('common.errorBoundary')

    return (
        <main className="flex min-h-screen items-center justify-center bg-background p-6" data-testid="app-not-found">
            <section className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">404</p>
                <h1 className="mt-3 text-xl font-semibold text-foreground">{t('notFoundTitle')}</h1>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{t('notFoundDescription')}</p>
                <Link
                    href="/"
                    data-testid="app-not-found-home"
                    className="mt-5 inline-flex h-9 items-center rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                    {t('backHome')}
                </Link>
            </section>
        </main>
    )
}
