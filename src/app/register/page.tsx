'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Cody } from '@/components/cody/Cody'
import { TopNavbar } from '@/components/layout/top-navbar'
import { ApiError } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { useAuthStore } from '@/stores/useAuthStore'

export default function RegisterPage() {
    const { t } = useI18n()
    const { register, isLoading } = useAuthStore()
    const [displayName, setDisplayName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [error, setError] = useState('')

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault()
        setError('')
        if (displayName.trim().length < 2) {
            setError(t('register.error.fallback'))
            return
        }
        if (password !== confirmPassword) {
            setError(t('register.error.passwordMismatch'))
            return
        }
        if (password.length < 8) {
            setError(t('register.error.passwordLength'))
            return
        }
        try {
            await register(email, password, displayName.trim())
            window.location.href = '/codesets'
        } catch (err) {
            if (err instanceof ApiError) setError(err.message)
            else setError(t('register.error.fallback'))
        }
    }

    return (
        <main className="flex min-h-screen flex-col bg-white text-black dark:bg-gray-950 dark:text-gray-100">
            <TopNavbar />
            <div className="cs-auth-bg flex flex-1 items-center justify-center px-4 py-12">
                <div className="relative w-full max-w-md">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src="/brand-icon.png"
                        alt="Code Scalpel"
                        className="absolute left-1/2 top-0 z-10 h-16 w-16 -translate-x-1/2 -translate-y-1/2"
                    />
                    <div className="rounded-2xl border border-gray-100 bg-white px-8 pb-8 pt-14 shadow-sm dark:border-gray-800 dark:bg-gray-900">
                        <h1 className="text-center text-4xl font-bold tracking-tight">{t('register.title')}</h1>
                        <p className="mt-1 text-center text-gray-500 dark:text-gray-400">{t('register.subtitle')}</p>

                        {error && (
                            <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-400">
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4">
                            <div>
                                <label htmlFor="displayName" className="block text-sm font-medium text-gray-900 dark:text-gray-200">
                                    {t('register.displayName')}
                                </label>
                                <input
                                    id="displayName"
                                    type="text"
                                    required
                                    value={displayName}
                                    onChange={(event) => setDisplayName(event.target.value)}
                                    className="form-input mt-1"
                                    placeholder={t('register.displayName')}
                                    autoComplete="name"
                                />
                            </div>

                            <div>
                                <label htmlFor="email" className="block text-sm font-medium text-gray-900 dark:text-gray-200">
                                    {t('register.email')}
                                </label>
                                <input
                                    id="email"
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(event) => setEmail(event.target.value)}
                                    className="form-input mt-1"
                                    placeholder={t('register.email')}
                                    autoComplete="email"
                                />
                            </div>

                            <div>
                                <label htmlFor="password" className="block text-sm font-medium text-gray-900 dark:text-gray-200">
                                    {t('register.password')}
                                </label>
                                <input
                                    id="password"
                                    type="password"
                                    required
                                    value={password}
                                    onChange={(event) => setPassword(event.target.value)}
                                    className="form-input mt-1"
                                    placeholder={t('register.passwordHint')}
                                    autoComplete="new-password"
                                />
                            </div>

                            <div>
                                <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-900 dark:text-gray-200">
                                    {t('register.confirm')}
                                </label>
                                <input
                                    id="confirmPassword"
                                    type="password"
                                    required
                                    value={confirmPassword}
                                    onChange={(event) => setConfirmPassword(event.target.value)}
                                    className="form-input mt-1"
                                    placeholder={t('register.confirmHint')}
                                    autoComplete="new-password"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={isLoading}
                                className="btn mt-2 w-full justify-center py-3 text-base font-medium disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {isLoading ? t('register.submitting') : t('register.submit')}
                            </button>
                        </form>

                        <p className="mt-5 text-center text-gray-700 dark:text-gray-300">
                            {t('register.haveAccount')}{' '}
                            <Link href="/login" className="font-medium text-blue-600 hover:underline">
                                {t('register.logIn')}
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
            <Cody />
        </main>
    )
}
