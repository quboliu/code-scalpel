'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, LockKeyhole } from 'lucide-react'
import { useAuthStore } from '@/stores/useAuthStore'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ApiError } from '@/lib/api'
import { LanguageToggle } from '@/components/ui/language-toggle'
import { useI18n } from '@/lib/i18n'

const defaultEmail = process.env.NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL || 'admin@codescalpel.local'
const defaultPassword = process.env.NEXT_PUBLIC_DEFAULT_LOGIN_PASSWORD || 'Admin123456!'

export default function LoginPage() {
    const { t } = useI18n()
    const router = useRouter()
    const { login, isLoading } = useAuthStore()
    const [email, setEmail] = useState(defaultEmail)
    const [password, setPassword] = useState(defaultPassword)
    const [error, setError] = useState('')

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')
        try {
            await login(email, password)
            router.push('/')
        } catch (err) {
            if (err instanceof ApiError) setError(err.message)
            else setError(t('login.errorFallback'))
        }
    }

    return (
        <main className="flex min-h-screen flex-col bg-neutral-50 text-foreground">
            <header className="flex items-center justify-between px-6 py-4">
                <Link href="/" className="flex items-center gap-1.5 text-sm text-neutral-500 transition-colors hover:text-neutral-950">
                    <ArrowLeft className="h-4 w-4" />
                    {t('login.backToOverview')}
                </Link>
                <LanguageToggle />
            </header>

            <div className="flex flex-1 items-center justify-center px-4 py-10 sm:py-12">
                <div className="w-full max-w-[380px]">
                    <div className="mb-6 text-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/brand-wordmark.png" alt="Code Scalpel" className="mx-auto w-40" draggable={false} />
                        <h1 className="mt-5 text-2xl font-bold tracking-tight text-neutral-950">{t('login.title')}</h1>
                        <p className="mt-1 text-sm leading-6 text-neutral-500">{t('login.description')}</p>
                    </div>

                    <div className="rounded-xl border border-black/[0.08] bg-white p-6 shadow-sm">
                        <form onSubmit={handleSubmit} className="space-y-4">
                            {error && (
                                <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-600">
                                    {error}
                                </div>
                            )}
                            <div className="rounded-lg border border-black/[0.08] bg-neutral-50 px-3 py-2 text-sm text-neutral-600">
                                {t('login.prefillHint')}
                            </div>
                            <Input
                                label={t('login.email')}
                                type="email"
                                placeholder={t('login.emailPlaceholder')}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoComplete="email"
                                className="h-10 rounded-full border-black/[0.08] bg-neutral-50/70 focus-visible:ring-black/[0.08]"
                            />
                            <Input
                                label={t('login.password')}
                                type="password"
                                placeholder={t('login.passwordPlaceholder')}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                autoComplete="current-password"
                                className="h-10 rounded-full border-black/[0.08] bg-neutral-50/70 focus-visible:ring-black/[0.08]"
                            />
                            <Button type="submit" className="h-10 w-full rounded-full" isLoading={isLoading}>
                                <LockKeyhole className="mr-1.5 h-4 w-4" />
                                {t('login.submit')}
                            </Button>
                        </form>

                        <p className="mt-5 text-center text-sm text-neutral-500">
                            {t('login.newHere')}{' '}
                            <Link href="/register" className="font-semibold text-neutral-950 underline-offset-2 hover:underline">
                                {t('login.createAccount')}
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </main>
    )
}
