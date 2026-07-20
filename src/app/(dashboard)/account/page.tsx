'use client'

import { useEffect, useState } from 'react'
import { LogOut, MonitorSmartphone, RefreshCw, TerminalSquare } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { ConfirmDialog } from '@/components/hf/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { api, type AuthSession } from '@/lib/api'
import { AVATAR_STYLES, DEFAULT_AVATAR_STYLE, getAvatarStyle, setAvatarStyle, type AvatarStyle } from '@/lib/avatar'
import { useI18n, type Locale } from '@/lib/i18n'
import { useAuthStore } from '@/stores/useAuthStore'

export default function AccountPage() {
    const { t, locale } = useI18n()
    const user = useAuthStore((state) => state.user)
    const logoutAll = useAuthStore((state) => state.logoutAll)
    const [style, setStyle] = useState<AvatarStyle>(DEFAULT_AVATAR_STYLE)
    const [sessions, setSessions] = useState<AuthSession[]>([])
    const [sessionsLoading, setSessionsLoading] = useState(false)
    const [sessionsError, setSessionsError] = useState('')
    const [logoutAllOpen, setLogoutAllOpen] = useState(false)
    const [logoutAllPending, setLogoutAllPending] = useState(false)

    useEffect(() => {
        if (user?.email) {
            setStyle(getAvatarStyle(user.email))
        }
    }, [user?.email])

    const pick = (nextStyle: AvatarStyle) => {
        if (!user?.email) return
        setStyle(nextStyle)
        setAvatarStyle(user.email, nextStyle)
    }

    const loadSessions = async () => {
        if (!user) return
        setSessionsLoading(true)
        setSessionsError('')
        try {
            const result = await api.auth.sessions()
            setSessions(result.sessions)
        } catch {
            setSessionsError(t('account.sessionsLoadFailed'))
        } finally {
            setSessionsLoading(false)
        }
    }

    useEffect(() => {
        void loadSessions()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id])

    const handleLogoutAll = async () => {
        setLogoutAllPending(true)
        try {
            await logoutAll()
            setLogoutAllOpen(false)
        } finally {
            setLogoutAllPending(false)
        }
    }

    return (
        <div className="flex-1 overflow-y-auto">
            <main className="mx-auto w-full max-w-3xl px-4 py-10">
                <h1 className="text-2xl font-bold tracking-tight">{t('account.title')}</h1>
                <p className="mt-1 text-sm text-gray-500">{t('account.subtitle')}</p>

                {!user ? (
                    <div className="mt-8 text-sm text-gray-400">{t('account.loading')}</div>
                ) : (
                    <>
                        <section className="mt-8 flex items-center gap-4 rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 dark:bg-gray-900 dark:ring-gray-800">
                            <Avatar email={user.email} name={user.display_name} style={style} size={64} />
                            <div className="min-w-0">
                                <div className="truncate text-lg font-semibold">{user.display_name || user.email}</div>
                                <div className="truncate text-sm text-gray-500">{user.email}</div>
                            </div>
                        </section>

                        <section className="mt-8">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{t('account.sessionsTitle')}</h2>
                                    <p className="mt-1 text-sm text-gray-500">{t('account.sessionsSubtitle')}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Button
                                        type="button"
                                        onClick={() => void loadSessions()}
                                        variant="outline"
                                        isLoading={sessionsLoading}
                                    >
                                        {!sessionsLoading ? <RefreshCw className="h-4 w-4" /> : null}
                                        {t('account.sessionsRefresh')}
                                    </Button>
                                    <Button
                                        type="button"
                                        onClick={() => setLogoutAllOpen(true)}
                                        disabled={logoutAllPending}
                                        variant="destructive"
                                    >
                                        <LogOut className="h-4 w-4" />
                                        {t('account.logoutAll')}
                                    </Button>
                                </div>
                            </div>

                            {sessionsError ? (
                                <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                                    {sessionsError}
                                </div>
                            ) : null}

                            <div className="mt-4 divide-y divide-gray-100 overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgb(16,24,40,0.04)] ring-1 ring-gray-200/80 dark:divide-gray-800 dark:bg-gray-900 dark:ring-gray-800">
                                {sessionsLoading && sessions.length === 0 ? (
                                    Array.from({ length: 3 }).map((_, index) => (
                                        <div key={index} className="flex items-center gap-3 px-4 py-3.5">
                                            <div className="h-8 w-8 flex-none animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
                                            <div className="min-w-0 flex-1 space-y-2">
                                                <div className="h-3.5 w-40 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
                                                <div className="h-3 w-24 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
                                            </div>
                                        </div>
                                    ))
                                ) : sessions.length === 0 && !sessionsLoading ? (
                                    <div className="px-4 py-5 text-sm text-gray-500">{t('account.noSessions')}</div>
                                ) : sessions.map((session) => {
                                    const device = describeUserAgent(session.user_agent, t)
                                    return (
                                        <div key={session.id} className="grid gap-2 px-4 py-3.5 sm:grid-cols-[1fr_auto] sm:items-center">
                                            <div className="flex min-w-0 items-center gap-3">
                                                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                                                    {device.kind === 'api' ? <TerminalSquare className="h-4 w-4" /> : <MonitorSmartphone className="h-4 w-4" />}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="truncate text-sm font-medium text-gray-900 dark:text-gray-100" title={session.user_agent || undefined}>
                                                            {device.label}
                                                        </span>
                                                        {session.current ? (
                                                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                                                                {t('account.currentSession')}
                                                            </span>
                                                        ) : null}
                                                    </div>
                                                    <div className="mt-0.5 text-xs text-gray-500">
                                                        {session.ip_address || t('account.unknownIp')}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-xs text-gray-500 sm:text-right">
                                                <div title={formatSessionTime(session.last_seen_at, locale)}>
                                                    {t('account.lastSeen', { time: relativeSessionTime(session.last_seen_at, locale) })}
                                                </div>
                                                <div className="mt-0.5 text-gray-400">{t('account.expiresAt', { time: formatSessionTime(session.expires_at, locale) })}</div>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </section>

                        <section className="mt-8">
                            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{t('account.avatarStyle')}</h2>
                            <p className="mt-1 text-sm text-gray-500">{t('account.avatarHint')}</p>

                            <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-7">
                                {AVATAR_STYLES.map((avatarStyle) => {
                                    const selected = avatarStyle.id === style
                                    return (
                                        <button
                                            key={avatarStyle.id}
                                            type="button"
                                            onClick={() => pick(avatarStyle.id)}
                                            aria-pressed={selected}
                                            className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition ${
                                                selected
                                                    ? 'border-blue-500 ring-2 ring-blue-200 dark:ring-blue-900'
                                                    : 'border-gray-100 hover:border-gray-300 dark:border-gray-800 dark:hover:border-gray-600'
                                            }`}
                                        >
                                            <Avatar email={user.email} name={user.display_name} style={avatarStyle.id} size={56} />
                                            <span className="text-xs text-gray-600 dark:text-gray-300">{t(avatarStyle.labelKey)}</span>
                                        </button>
                                    )
                                })}
                            </div>

                            <p className="mt-4 text-xs text-gray-400">
                                {t('account.attribution')}{' '}
                                <a href="https://www.dicebear.com/" target="_blank" rel="noreferrer" className="underline">
                                    DiceBear
                                </a>
                                {' / '}
                                <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline">
                                    CC BY 4.0
                                </a>
                            </p>
                        </section>
                    </>
                )}
            </main>
            <ConfirmDialog
                open={logoutAllOpen}
                title={t('account.logoutAllConfirmTitle')}
                description={t('account.logoutAllConfirmDescription')}
                confirmLabel={t('account.logoutAllConfirmAction')}
                cancelLabel={t('common.cancel')}
                danger
                pending={logoutAllPending}
                onConfirm={() => void handleLogoutAll()}
                onCancel={() => setLogoutAllOpen(false)}
            />
        </div>
    )
}

function formatSessionTime(value: string, locale: Locale) {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return value
    return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date)
}

// 「2 小时前」这类相对时间；超过 7 天退回绝对时间（相对时间在长跨度下反而难读）。
function relativeSessionTime(value: string, locale: Locale) {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return value
    const diffMs = date.getTime() - Date.now()
    const absSec = Math.abs(diffMs) / 1000
    if (absSec > 7 * 86400) return formatSessionTime(value, locale)
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
    if (absSec < 60) return rtf.format(Math.round(diffMs / 1000), 'second')
    if (absSec < 3600) return rtf.format(Math.round(diffMs / 60000), 'minute')
    if (absSec < 86400) return rtf.format(Math.round(diffMs / 3600000), 'hour')
    return rtf.format(Math.round(diffMs / 86400000), 'day')
}

// 轻量 UA 解析：只求「Chrome · macOS」级别的可读性，不引第三方解析库。
// BFF 未透传 UA 的历史会话（记成 node/undici）归为「API 客户端」。
function describeUserAgent(
    ua: string | null | undefined,
    t: (key: string) => string,
): { label: string; kind: 'browser' | 'api' | 'unknown' } {
    if (!ua) return { label: t('account.unknownDevice'), kind: 'unknown' }
    if (/^(node|undici|node-fetch|got|axios|curl)\b/i.test(ua.trim()) || /node-fetch|undici/i.test(ua)) {
        return { label: t('account.apiClient'), kind: 'api' }
    }
    const browser = /Edg\//.test(ua)
        ? 'Edge'
        : /OPR\//.test(ua)
          ? 'Opera'
          : /Chrome\//.test(ua)
            ? 'Chrome'
            : /Firefox\//.test(ua)
              ? 'Firefox'
              : /Safari\//.test(ua) && /Version\//.test(ua)
                ? 'Safari'
                : null
    const os = /Windows NT/.test(ua)
        ? 'Windows'
        : /iPhone|iPad/.test(ua)
          ? 'iOS'
          : /Mac OS X/.test(ua)
            ? 'macOS'
            : /Android/.test(ua)
              ? 'Android'
              : /Linux/.test(ua)
                ? 'Linux'
                : null
    if (browser || os) return { label: [browser, os].filter(Boolean).join(' · '), kind: 'browser' }
    return { label: ua.length > 48 ? `${ua.slice(0, 48)}…` : ua, kind: 'unknown' }
}
