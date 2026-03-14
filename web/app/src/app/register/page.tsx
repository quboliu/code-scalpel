'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, UserPlus2 } from 'lucide-react'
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
            router.push('/codesets')
        } catch (err) {
            if (err instanceof ApiError) {
                setError(err.message)
            } else {
                setError(t('register.error.fallback'))
            }
        }
    }

    return (
        <main className="flex min-h-screen flex-col bg-background">
            <header className="flex items-center justify-between border-b px-6 py-4">
                <Link href="/login" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                    <ArrowLeft className="h-4 w-4" />
                    {t('register.signIn')}
                </Link>
                <LanguageToggle />
            </header>

            <div className="flex flex-1 items-center justify-center px-4 py-12">
                <Card className="w-full max-w-md">
                    <CardHeader>
                        <CardTitle className="text-xl">{t('register.title')}</CardTitle>
                        <CardDescription>{t('register.description')}</CardDescription>
                    </CardHeader>
                    <form onSubmit={handleSubmit}>
                        <CardContent className="space-y-4">
                            {error && (
                                <div className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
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
                        </CardContent>
                        <CardFooter className="flex flex-col gap-3">
                            <Button type="submit" className="w-full" isLoading={isLoading}>
                                <UserPlus2 className="mr-1.5 h-4 w-4" />
                                {t('register.submit')}
                            </Button>
                            <p className="text-center text-sm text-muted-foreground">
                                {t('register.haveAccount')}{' '}
                                <Link href="/login" className="font-medium text-primary hover:underline">
                                    {t('register.signIn')}
                                </Link>
                            </p>
                            <p className="text-center text-xs text-muted-foreground">
                                {t('register.jwtSession')}
                            </p>
                        </CardFooter>
                    </form>
                </Card>
            </div>
        </main>
    )
}
