'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, GitBranch, UserPlus2 } from 'lucide-react'
import { useAuthStore } from '@/stores/useAuthStore'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ApiError } from '@/lib/api'
import { LanguageToggle } from '@/components/ui/language-toggle'
import { useI18n } from '@/lib/i18n'

export default function RegisterPage() {
    const { t } = useI18n()
    const router = useRouter()
    const { register, isLoading } = useAuthStore()
    const [displayName, setDisplayName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [error, setError] = useState('')

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError('')
        if (password !== confirmPassword) { setError(t('register.error.passwordMismatch')); return }
        if (password.length < 8) { setError(t('register.error.passwordLength')); return }
        try {
            await register(email, password, displayName)
            router.push('/codesets')
        } catch (err) {
            if (err instanceof ApiError) setError(err.message)
            else setError(t('register.error.fallback'))
        }
    }

    return (
        <main className="flex min-h-screen flex-col bg-gradient-to-b from-amber-50/40 to-white">
            <header className="flex items-center justify-between px-6 py-4">
                <Link href="/login" className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition-colors">
                    <ArrowLeft className="h-4 w-4" />
                    {t('register.signIn')}
                </Link>
                <LanguageToggle />
            </header>

            <div className="flex flex-1 items-center justify-center px-4 py-12">
                <div className="w-full max-w-sm">
                    <div className="mb-8 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-yellow-400 to-amber-500 text-white shadow-lg shadow-amber-200/50">
                            <GitBranch className="h-6 w-6" />
                        </div>
                        <h1 className="mt-4 text-2xl font-bold text-gray-900">{t('register.title')}</h1>
                        <p className="mt-1 text-sm text-gray-500">{t('register.description')}</p>
                    </div>

                    <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-hf">
                        <form onSubmit={handleSubmit} className="space-y-4">
                            {error && (
                                <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-600">
                                    {error}
                                </div>
                            )}
                            <Input
                                label={t('register.displayName')}
                                type="text"
                                placeholder={t('register.displayNamePlaceholder')}
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                required
                            />
                            <Input
                                label={t('register.email')}
                                type="email"
                                placeholder={t('register.emailPlaceholder')}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoComplete="email"
                            />
                            <Input
                                label={t('register.password')}
                                type="password"
                                placeholder={t('register.passwordPlaceholder')}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                autoComplete="new-password"
                            />
                            <Input
                                label={t('register.confirmPassword')}
                                type="password"
                                placeholder={t('register.confirmPasswordPlaceholder')}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                required
                                autoComplete="new-password"
                            />
                            <Button type="submit" className="w-full" isLoading={isLoading}>
                                <UserPlus2 className="mr-1.5 h-4 w-4" />
                                {t('register.submit')}
                            </Button>
                        </form>

                        <p className="mt-5 text-center text-sm text-gray-500">
                            {t('register.haveAccount')}{' '}
                            <Link href="/login" className="font-semibold text-amber-600 hover:text-amber-700">
                                {t('register.signIn')}
                            </Link>
                        </p>
                        <p className="mt-2 text-center text-xs text-gray-400">
                            {t('register.jwtSession')}
                        </p>
                    </div>
                </div>
            </div>
        </main>
    )
}
