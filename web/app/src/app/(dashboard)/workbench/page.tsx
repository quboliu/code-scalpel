'use client'

/**
 * Workbench 欢迎页（IDE 主区）。
 *
 * VSCode 系欢迎页：标题 + 三个大「New Draw / New Doc / New Code」启动入口
 * + 「最近打开」列表（复用 /studio/assets 数据，按 updated_at 取前若干）。
 * 左侧 MyBucket Explorer 常驻侧栏在 layout.tsx 提供。
 */

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Clock, Code2, FileText, Network, Sparkles } from 'lucide-react'
import { api, type StudioAsset } from '@/lib/api'
import { useI18n, type Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

type StartTile = {
    href: string
    title: string
    desc: string
    icon: typeof Sparkles
    tone: string
}

const RECENT_LIMIT = 8

export default function WorkbenchHome() {
    const { locale, t } = useI18n()
    const router = useRouter()
    const [recent, setRecent] = useState<StudioAsset[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        let cancelled = false
        setLoading(true)
        api.studio
            .listAssets({ type: 'all', status: 'all', page: 1, page_size: RECENT_LIMIT })
            .then((res) => {
                if (cancelled) return
                setRecent(Array.isArray(res.items) ? res.items.slice(0, RECENT_LIMIT) : [])
            })
            .catch(() => {
                if (!cancelled) setRecent([])
            })
            .finally(() => {
                if (!cancelled) setLoading(false)
            })
        return () => {
            cancelled = true
        }
    }, [])

    const openAsset = useCallback(
        (asset: StudioAsset) => {
            if (asset.kind === 'diagram') {
                router.push(`/workbench/draw#load-diagram=${encodeURIComponent(asset.id)}`)
                return
            }
            router.push(`/workbench/doc?doc=${encodeURIComponent(asset.id)}`)
        },
        [router],
    )

    const tiles: StartTile[] = [
        {
            href: '/workbench/draw',
            title: t('workbench.home.newDraw.title'),
            desc: t('workbench.home.newDraw.desc'),
            icon: Sparkles,
            tone: 'text-violet-700 bg-violet-50 border-violet-100',
        },
        {
            href: '/workbench/doc',
            title: t('workbench.home.newDoc.title'),
            desc: t('workbench.home.newDoc.desc'),
            icon: FileText,
            tone: 'text-emerald-700 bg-emerald-50 border-emerald-100',
        },
        {
            href: '/workbench/code',
            title: t('workbench.home.newCode.title'),
            desc: t('workbench.home.newCode.desc'),
            icon: Code2,
            tone: 'text-sky-700 bg-sky-50 border-sky-100',
        },
    ]

    return (
        <div className="mx-auto w-full max-w-4xl px-6 py-10">
            <header>
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t('workbench.home.title')}</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">{t('workbench.home.subtitle')}</p>
            </header>

            {/* 快捷启动 */}
            <section className="mt-8">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('workbench.home.start')}
                </h2>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                    {tiles.map((tile) => (
                        <Link
                            key={tile.href}
                            href={tile.href}
                            className="group flex flex-col rounded-xl border border-border/60 bg-card p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
                        >
                            <div className={cn('inline-flex h-10 w-10 items-center justify-center rounded-lg border', tile.tone)}>
                                <tile.icon className="h-5 w-5" />
                            </div>
                            <h3 className="mt-4 text-base font-semibold text-foreground">{tile.title}</h3>
                            <p className="mt-1 text-sm leading-6 text-muted-foreground">{tile.desc}</p>
                        </Link>
                    ))}
                </div>
            </section>

            {/* 最近打开 */}
            <section className="mt-10">
                <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {t('workbench.home.recent')}
                    </h2>
                    <Link href="/studio" className="text-xs font-medium text-primary hover:underline">
                        {t('workbench.home.openAll')}
                    </Link>
                </div>

                {loading ? (
                    <p className="mt-4 text-sm text-muted-foreground">{t('workbench.home.recentLoading')}</p>
                ) : recent.length === 0 ? (
                    <p className="mt-4 text-sm text-muted-foreground">{t('workbench.home.recentEmpty')}</p>
                ) : (
                    <ul className="mt-3 divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60 bg-card">
                        {recent.map((asset) => (
                            <RecentRow key={`${asset.kind}-${asset.id}`} asset={asset} locale={locale} onOpen={() => openAsset(asset)} t={t} />
                        ))}
                    </ul>
                )}
            </section>
        </div>
    )
}

function RecentRow({
    asset,
    locale,
    onOpen,
    t,
}: {
    asset: StudioAsset
    locale: Locale
    onOpen: () => void
    t: (key: string, vars?: Record<string, string | number>) => string
}) {
    const isDiagram = asset.kind === 'diagram'
    const title = asset.title.trim() || t('workbench.explorer.untitled')
    const badge = isDiagram ? asset.engine || t('workbench.explorer.kind.diagram') : t('workbench.explorer.kind.doc')
    const relative = formatRelativeTime(asset.updated_at, locale)

    return (
        <li>
            <button
                type="button"
                onClick={onOpen}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50"
            >
                <div
                    className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                        isDiagram ? 'border-sky-100 bg-sky-50 text-sky-700' : 'border-violet-100 bg-violet-50 text-violet-700',
                    )}
                >
                    {isDiagram ? <Network className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{title}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{badge}</p>
                </div>
                {relative ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {relative}
                    </span>
                ) : null}
            </button>
        </li>
    )
}

function formatRelativeTime(value: string, locale: Locale) {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ''

    const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000)
    const absSeconds = Math.abs(diffSeconds)
    const rtf = new Intl.RelativeTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', { numeric: 'auto' })

    if (absSeconds < 60) return rtf.format(diffSeconds, 'second')
    if (absSeconds < 3600) return rtf.format(Math.round(diffSeconds / 60), 'minute')
    if (absSeconds < 86400) return rtf.format(Math.round(diffSeconds / 3600), 'hour')
    if (absSeconds < 2592000) return rtf.format(Math.round(diffSeconds / 86400), 'day')
    if (absSeconds < 31536000) return rtf.format(Math.round(diffSeconds / 2592000), 'month')
    return rtf.format(Math.round(diffSeconds / 31536000), 'year')
}
