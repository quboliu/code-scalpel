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

export default function RegisterPage() {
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
            setError('Passwords do not match')
            return
        }

        if (password.length < 8) {
            setError('Password must be at least 8 characters')
            return
        }

        try {
            await register(email, password, displayName)
            router.push('/projects')
        } catch (err) {
            if (err instanceof ApiError) {
                setError(err.message)
            } else {
                setError('Unable to create account. Please retry.')
            }
        }
    }

    return (
        <main className="mx-auto grid min-h-screen w-full max-w-5xl items-center px-4 py-8 sm:px-6 lg:px-10">
            <Card className="mx-auto w-full max-w-2xl border-slate-300 shadow-[0_16px_35px_rgba(16,42,57,0.12)]">
                <CardHeader>
                    <p className="app-kicker">Workspace Access</p>
                    <CardTitle className="text-2xl">Create Your Code Scalpel Account</CardTitle>
                    <CardDescription>Provision your account and open the analysis dashboard.</CardDescription>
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
                                label="Display Name"
                                type="text"
                                placeholder="Platform operator"
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                required
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <Input
                                label="Email"
                                type="email"
                                placeholder="you@company.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoComplete="email"
                            />
                        </div>
                        <Input
                            label="Password"
                            type="password"
                            placeholder="At least 8 characters"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            autoComplete="new-password"
                        />
                        <Input
                            label="Confirm Password"
                            type="password"
                            placeholder="Repeat password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                            autoComplete="new-password"
                        />
                    </CardContent>
                    <CardFooter className="flex flex-col gap-3">
                        <Button type="submit" className="w-full" isLoading={isLoading}>
                            <UserPlus2 className="mr-1.5 h-4 w-4" />
                            Create Account
                        </Button>
                        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-sm text-slate-600">
                            <span className="inline-flex items-center gap-1">
                                <User2 className="h-3.5 w-3.5" />
                                Already have an account?
                            </span>
                            <Link href="/login" className="font-semibold text-primary-700 hover:text-primary-800">
                                Sign in
                            </Link>
                        </div>
                        <div className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.09em] text-slate-500">
                            <KeyRound className="h-3.5 w-3.5" />
                            JWT authenticated session
                        </div>
                    </CardFooter>
                </form>
            </Card>
        </main>
    )
}
