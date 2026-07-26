'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'

const MOVED_PREFIXES = ['/templates', '/doc-templates']

function isMovedPath(pathname: string): boolean {
    return MOVED_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
}

export function NotFoundRecovery() {
    const t = useTranslations('common.errorBoundary')
    const pathname = usePathname()
    const router = useRouter()
    const [canGoBack, setCanGoBack] = useState(false)

    useEffect(() => {
        try {
            const referrer = document.referrer
            if (!referrer) {
                setCanGoBack(false)
                return
            }
            const referrerUrl = new URL(referrer)
            setCanGoBack(
                referrerUrl.origin === window.location.origin && window.history.length > 1,
            )
        } catch {
            setCanGoBack(false)
        }
    }, [])

    return (
        <div className="mt-4 space-y-3">
            <p
                className="break-all font-mono text-xs text-muted-foreground"
                data-testid="app-not-found-path"
            >
                {pathname}
            </p>
            {isMovedPath(pathname) && (
                <p className="text-sm text-muted-foreground" data-testid="app-not-found-moved">
                    {t('templatesMoved')}{' '}
                    <Link
                        href="/diagram-sets"
                        data-testid="app-not-found-moved-link"
                        className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
                    >
                        {t('templatesMovedLink')}
                    </Link>
                </p>
            )}
            {canGoBack && (
                <button
                    type="button"
                    data-testid="app-not-found-back"
                    onClick={() => router.back()}
                    className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                    {t('goBack')}
                </button>
            )}
        </div>
    )
}
