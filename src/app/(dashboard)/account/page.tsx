'use client'

import { useEffect, useState } from 'react'
import { LogOut, RefreshCw } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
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
                        <section className="mt-8 flex items-center gap-4 rounded-xl border border-gray-100 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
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
                                    <button
                                        type="button"
                                        onClick={() => void loadSessions()}
                                        disabled={sessionsLoading}
                                        className="inline-flex h-9 items-center gap-2 rounded-md border border-gray-200 px-3 text-sm text-gray-700 transition hover:border-gray-300 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-800 dark:text-gray-200 dark:hover:border-gray-700 dark:hover:bg-gray-900"
                                    >
                                        <RefreshCw className={`h-4 w-4 ${sessionsLoading ? 'animate-spin' : ''}`} />
                                        {t('account.sessionsRefresh')}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void handleLogoutAll()}
                                        disabled={logoutAllPending}
                                        className="inline-flex h-9 items-center gap-2 rounded-md border border-red-200 px-3 text-sm text-red-700 transition hover:border-red-300 hover:bg-red-50 disabled:opacity-60 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/30"
                                    >
                                        <LogOut className="h-4 w-4" />
                                        {t('account.logoutAll')}
                                    </button>
                                </div>
                            </div>

                            {sessionsError ? (
                                <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                                    {sessionsError}
                                </div>
                            ) : null}

                            <div className="mt-4 divide-y divide-gray-100 overflow-hidden rounded-md border border-gray-100 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
                                {sessions.length === 0 && !sessionsLoading ? (
                                    <div className="px-4 py-5 text-sm text-gray-500">{t('account.noSessions')}</div>
                                ) : sessions.map((session) => (
                                    <div key={session.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto]">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                                                    {session.user_agent || t('account.unknownDevice')}
                                                </span>
                                                {session.current ? (
                                                    <span className="rounded-sm bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                                                        {t('account.currentSession')}
                                                    </span>
                                                ) : null}
                                            </div>
                                            <div className="mt-1 text-xs text-gray-500">
                                                {session.ip_address || t('account.unknownIp')}
                                            </div>
                                        </div>
                                        <div className="text-xs text-gray-500 sm:text-right">
                                            <div>{t('account.lastSeen', { time: formatSessionTime(session.last_seen_at, locale) })}</div>
                                            <div>{t('account.expiresAt', { time: formatSessionTime(session.expires_at, locale) })}</div>
                                        </div>
                                    </div>
                                ))}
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
