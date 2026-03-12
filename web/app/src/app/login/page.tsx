'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, LockKeyhole } from 'lucide-react'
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
        <main className="flex min-h-screen flex-col bg-background">
            <header className="flex items-center justify-between border-b px-6 py-4">
                <Link href="/" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                    <ArrowLeft className="h-4 w-4" />
                    {t('login.backToOverview')}
                </Link>
                <LanguageToggle />
            </header>

            <div className="flex flex-1 items-center justify-center px-4 py-12">
                <Card className="w-full max-w-md">
                    <CardHeader>
                        <CardTitle className="text-xl">{t('login.title')}</CardTitle>
                        <CardDescription>{t('login.description')}</CardDescription>
                    </CardHeader>
                    <form onSubmit={handleSubmit}>
                        <CardContent className="space-y-4">
                            {error && (
                                <div className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                                    {error}
                                </div>
                            )}
                            <div className="rounded-md border border-yellow-500/30 bg-yellow-50 px-3 py-2 text-sm text-yellow-800 dark:bg-yellow-950/30 dark:text-yellow-200">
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
                            <p className="text-center text-sm text-muted-foreground">
                                {t('login.newHere')}{' '}
                                <Link href="/register" className="font-medium text-primary hover:underline">
                                    {t('login.createAccount')}
                                </Link>
                            </p>
                        </CardFooter>
                    </form>
                </Card>
            </div>
        </main>
    )
}
