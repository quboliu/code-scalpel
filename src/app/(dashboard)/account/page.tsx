'use client'

import { useEffect, useState } from 'react'
import { Avatar } from '@/components/Avatar'
import { AVATAR_STYLES, DEFAULT_AVATAR_STYLE, getAvatarStyle, setAvatarStyle, type AvatarStyle } from '@/lib/avatar'
import { useI18n } from '@/lib/i18n'
import { useAuthStore } from '@/stores/useAuthStore'

export default function AccountPage() {
    const { t } = useI18n()
    const user = useAuthStore((state) => state.user)
    const [style, setStyle] = useState<AvatarStyle>(DEFAULT_AVATAR_STYLE)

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
