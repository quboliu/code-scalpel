'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { UserPlus2, User2, KeyRound } from 'lucide-react'
import { useAuthStore } from '@/stores/useAuthStore'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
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

        if (password !== confirmPassword) {
            setError(t('register.error.passwordMismatch'))
            return
        }

        if (password.length < 8) {
            setError(t('register.error.passwordLength'))
            return
        }

        try {
            await register(email, password, displayName)
            router.push('/projects')
        } catch (err) {
            if (err instanceof ApiError) {
                setError(err.message)
            } else {
                setError(t('register.error.fallback'))
            }
        }
    }

    return (
        <main className="mx-auto grid min-h-screen w-full max-w-5xl items-center px-4 py-8 sm:px-6 lg:px-10">
            <Card className="mx-auto w-full max-w-2xl border-slate-300 shadow-[0_16px_35px_rgba(16,42,57,0.12)]">
                <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="app-kicker">{t('register.kicker')}</p>
                            <CardTitle className="text-2xl">{t('register.title')}</CardTitle>
                            <CardDescription>{t('register.description')}</CardDescription>
                        </div>
                        <LanguageToggle />
                    </div>
                </CardHeader>
                <form onSubmit={handleSubmit}>
                    <CardContent className="grid gap-4 sm:grid-cols-2">
                        {error && (
                            <div className="sm:col-span-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                                {error}
                            </div>
                        )}
                        <div className="sm:col-span-2">
                            <Input
                                label={t('register.displayName')}
                                type="text"
                                placeholder={t('register.displayNamePlaceholder')}
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                required
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <Input
                                label={t('register.email')}
                                type="email"
                                placeholder={t('register.emailPlaceholder')}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoComplete="email"
                            />
                        </div>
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
                    </CardContent>
                    <CardFooter className="flex flex-col gap-3">
                        <Button type="submit" className="w-full" isLoading={isLoading}>
                            <UserPlus2 className="mr-1.5 h-4 w-4" />
                            {t('register.submit')}
                        </Button>
                        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-sm text-slate-600">
                            <span className="inline-flex items-center gap-1">
                                <User2 className="h-3.5 w-3.5" />
                                {t('register.haveAccount')}
                            </span>
                            <Link href="/login" className="font-semibold text-primary-700 hover:text-primary-800">
                                {t('register.signIn')}
                            </Link>
                        </div>
                        <div className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.09em] text-slate-500">
                            <KeyRound className="h-3.5 w-3.5" />
                            {t('register.jwtSession')}
                        </div>
                    </CardFooter>
                </form>
            </Card>
        </main>
    )
}
