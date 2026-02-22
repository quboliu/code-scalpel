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

export default function LoginPage() {
    const router = useRouter()
    const { login, isLoading } = useAuthStore()
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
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
                setError('Unable to sign in. Please retry.')
            }
        }
    }

    return (
        <main className="mx-auto grid min-h-screen w-full max-w-7xl grid-cols-1 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:px-10 lg:py-12">
            <section className="app-shell hidden p-8 lg:block">
                <p className="app-kicker">Semantic Analysis Workspace</p>
                <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900">Operate Code Intelligence, Not Just Uploads</h1>
                <p className="mt-3 max-w-xl text-base leading-7 text-slate-600">
                    Access project operations, run language workers, inspect analysis jobs, and navigate graph structure in one control plane.
                </p>
                <div className="mt-8 grid gap-3">
                    {[
                        'Project-level analysis workflow and job history',
                        'Graph exploration with package filtering and node drill-down',
                        'File browser for source and output inspection',
                    ].map((item) => (
                        <div key={item} className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
                            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" />
                            {item}
                        </div>
                    ))}
                </div>
            </section>

            <section className="flex items-center">
                <Card className="w-full border-slate-300 shadow-[0_16px_35px_rgba(16,42,57,0.12)]">
                    <CardHeader>
                        <CardTitle className="text-2xl">Sign In</CardTitle>
                        <CardDescription>Enter your account credentials to continue.</CardDescription>
                    </CardHeader>
                    <form onSubmit={handleSubmit}>
                        <CardContent className="space-y-4">
                            {error && (
                                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                                    {error}
                                </div>
                            )}
                            <Input
                                label="Email"
                                type="email"
                                placeholder="you@company.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoComplete="email"
                            />
                            <Input
                                label="Password"
                                type="password"
                                placeholder="Your password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                autoComplete="current-password"
                            />
                        </CardContent>
                        <CardFooter className="flex flex-col gap-3">
                            <Button type="submit" className="w-full" isLoading={isLoading}>
                                <LockKeyhole className="mr-1.5 h-4 w-4" />
                                Access Dashboard
                            </Button>
                            <p className="text-sm text-slate-600">
                                New here?{' '}
                                <Link href="/register" className="font-semibold text-primary-700 hover:text-primary-800">
                                    Create account
                                </Link>
                            </p>
                            <Link href="/" className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500 hover:text-slate-700">
                                <Mail className="h-3.5 w-3.5" />
                                Back to Overview
                            </Link>
                        </CardFooter>
                    </form>
                </Card>
            </section>
        </main>
    )
}
