'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Cody } from '@/components/cody/Cody'
import { TopNavbar } from '@/components/layout/top-navbar'
import { ApiError } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { safeRedirect } from '@/lib/safeRedirect'
import { useAuthStore } from '@/stores/useAuthStore'

function LoginForm() {
    const { t } = useI18n()
    const searchParams = useSearchParams()
    // R3（task 202607120521，已亲验）：这里原本是 `searchParams.get('redirect') || '/codesets'`，
    // 拿到什么就往 window.location.href 里塞什么——`?redirect=javascript:alert(document.domain)`
    // 会在**本源执行脚本**（认证后反射型 XSS），`?redirect=https://attacker.example` 会真的外跳。
    // safeRedirect 只放行站内相对路径。
    const redirect = safeRedirect(searchParams.get('redirect'))
    const { login, isLoading } = useAuthStore()
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault()
        setError('')
        try {
            await login(email, password)
            window.location.href = redirect
        } catch (err) {
            if (err instanceof ApiError) setError(err.message)
            else setError(t('login.errorFallback'))
        }
    }

    return (
        <div className="cs-auth-bg flex flex-1 items-center justify-center px-4 py-12">
            <div className="relative w-full max-w-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src="/brand-icon.png"
                    alt="Code Scalpel"
                    className="absolute left-1/2 top-0 z-10 h-16 w-16 -translate-x-1/2 -translate-y-1/2"
                />
                <div className="rounded-2xl border border-gray-100 bg-white px-8 pb-8 pt-14 shadow-sm dark:border-gray-800 dark:bg-gray-900">
                    <h1 className="text-center text-4xl font-bold tracking-tight">{t('login.title')}</h1>
                    <p className="mt-1 text-center text-gray-500 dark:text-gray-400">{t('login.subtitle')}</p>

                    {error && (
                        <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-400">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4">
                        <div>
                            <label htmlFor="email" className="block text-sm font-medium text-gray-900 dark:text-gray-200">
                                {t('login.email')}
                            </label>
                            <input
                                id="email"
                                type="email"
                                required
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                className="form-input mt-1"
                                placeholder={t('login.email')}
                                autoComplete="email"
                            />
                        </div>

                        <div>
                            <div className="flex items-center justify-between">
                                <label htmlFor="password" className="block text-sm font-medium text-gray-900 dark:text-gray-200">
                                    {t('login.password')}
                                </label>
                                <a
                                    href="#"
                                    onClick={(event) => event.preventDefault()}
                                    className="text-sm text-gray-500 underline hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                                >
                                    {t('login.forgot')}
                                </a>
                            </div>
                            <input
                                id="password"
                                type="password"
                                required
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                className="form-input mt-1"
                                placeholder={t('login.password')}
                                autoComplete="current-password"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={isLoading}
                            className="btn mt-2 w-full justify-center py-3 text-base font-medium disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {isLoading ? t('login.submitting') : t('login.submit')}
                        </button>
                    </form>

                    <p className="mt-5 text-center text-gray-700 dark:text-gray-300">
                        {t('login.noAccount')}{' '}
                        <Link href="/register" className="font-medium text-blue-600 hover:underline">
                            {t('login.signUp')}
                        </Link>
                    </p>

                    <p className="mt-4 rounded-lg bg-gray-50 px-3 py-2 text-center text-xs text-gray-500 dark:bg-gray-800/50">
                        {t('login.demoHint')}
                    </p>
                </div>
            </div>
        </div>
    )
}

export default function LoginPage() {
    return (
        <main className="flex min-h-screen flex-col bg-white text-black dark:bg-gray-950 dark:text-gray-100">
            <TopNavbar />
            <Suspense fallback={<div className="cs-auth-bg flex-1" />}>
                <LoginForm />
            </Suspense>
            <Cody />
        </main>
    )
}
