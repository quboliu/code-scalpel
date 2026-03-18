'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, GitBranch, LockKeyhole } from 'lucide-react'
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
            router.push('/codesets')
        } catch (err) {
            if (err instanceof ApiError) setError(err.message)
            else setError(t('login.errorFallback'))
        }
    }

    return (
        <main className="flex min-h-screen flex-col bg-gradient-to-b from-amber-50/40 to-white">
            <header className="flex items-center justify-between px-6 py-4">
                <Link href="/" className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition-colors">
                    <ArrowLeft className="h-4 w-4" />
                    {t('login.backToOverview')}
                </Link>
                <LanguageToggle />
            </header>

            <div className="flex flex-1 items-center justify-center px-4 py-12">
                <div className="w-full max-w-sm">
                    {/* Logo */}
                    <div className="mb-8 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-yellow-400 to-amber-500 text-white shadow-lg shadow-amber-200/50">
                            <GitBranch className="h-6 w-6" />
                        </div>
                        <h1 className="mt-4 text-2xl font-bold text-gray-900">{t('login.title')}</h1>
                        <p className="mt-1 text-sm text-gray-500">{t('login.description')}</p>
                    </div>

                    {/* Form Card */}
                    <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-hf">
                        <form onSubmit={handleSubmit} className="space-y-4">
                            {error && (
                                <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-600">
                                    {error}
                                </div>
                            )}
                            <div className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-sm text-amber-700">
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
                            />
                            <Input
                                label={t('login.password')}
                                type="password"
                                placeholder={t('login.passwordPlaceholder')}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                autoComplete="current-password"
                            />
                            <Button type="submit" className="w-full" isLoading={isLoading}>
                                <LockKeyhole className="mr-1.5 h-4 w-4" />
                                {t('login.submit')}
                            </Button>
                        </form>

                        <p className="mt-5 text-center text-sm text-gray-500">
                            {t('login.newHere')}{' '}
                            <Link href="/register" className="font-semibold text-amber-600 hover:text-amber-700">
                                {t('login.createAccount')}
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </main>
    )
}
