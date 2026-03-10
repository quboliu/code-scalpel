'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { LockKeyhole, Mail, ShieldCheck } from 'lucide-react'
import { useAuthStore } from '@/stores/useAuthStore'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { ApiError } from '@/lib/api'
import { LanguageToggle } from '@/components/ui/language-toggle'
import { useI18n } from '@/lib/i18n'

const defaultEmail = process.env.NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL || 'admin@codescalpel.local'
const defaultPassword = process.env.NEXT_PUBLIC_DEFAULT_LOGIN_PASSWORD || 'Admin123456!'

export default function LoginPage() {
    const { t, list } = useI18n()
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
            router.push('/projects')
        } catch (err) {
            if (err instanceof ApiError) {
                setError(err.message)
            } else {
                setError(t('login.errorFallback'))
            }
        }
    }

    return (
        <main className="mx-auto grid min-h-screen w-full max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1.08fr_0.92fr] lg:px-10 lg:py-8">
            <section className="app-hero-panel hidden p-8 lg:flex lg:flex-col lg:justify-between">
                <div>
                    <div className="flex items-center justify-between gap-3">
                        <p className="app-kicker">{t('login.heroKicker')}</p>
                        <LanguageToggle />
                    </div>
                    <h1 className="mt-5 max-w-2xl text-5xl font-extrabold tracking-[-0.06em] text-slate-950">{t('login.heroTitle')}</h1>
                    <p className="mt-4 max-w-xl text-base leading-8 text-slate-600">{t('login.heroDescription')}</p>
                </div>

                <div className="space-y-3">
                    {list('login.heroPoints').map((item) => (
                        <div key={item} className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-white/76 px-4 py-4 text-sm text-slate-700">
                            <div className="flex items-start gap-3">
                                <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary-strong)]">
                                    <ShieldCheck className="h-4 w-4" />
                                </span>
                                <span className="leading-7">{item}</span>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            <section className="flex items-center">
                <Card className="w-full">
                    <CardHeader>
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <p className="app-kicker">{t('login.heroKicker')}</p>
                                <CardTitle className="mt-2 text-[2rem]">{t('login.title')}</CardTitle>
                                <CardDescription>{t('login.description')}</CardDescription>
                            </div>
                            <div className="lg:hidden">
                                <LanguageToggle />
                            </div>
                        </div>
                    </CardHeader>
                    <form onSubmit={handleSubmit}>
                        <CardContent className="space-y-4">
                            {error && (
                                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                                    {error}
                                </div>
                            )}
                            <div className="rounded-[20px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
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
                        </CardContent>
                        <CardFooter className="flex flex-col gap-3">
                            <Button type="submit" className="w-full" isLoading={isLoading}>
                                <LockKeyhole className="mr-1.5 h-4 w-4" />
                                {t('login.submit')}
                            </Button>
                            <p className="text-sm text-slate-600">
                                {t('login.newHere')}{' '}
                                <Link href="/register" className="font-semibold text-primary-700 hover:text-primary-800">
                                    {t('login.createAccount')}
                                </Link>
                            </p>
                            <Link href="/" className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 hover:text-slate-700">
                                <Mail className="h-3.5 w-3.5" />
                                {t('login.backToOverview')}
                            </Link>
                        </CardFooter>
                    </form>
                </Card>
            </section>
        </main>
    )
}
