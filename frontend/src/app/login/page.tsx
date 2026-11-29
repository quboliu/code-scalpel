'use client'

import { Suspense, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { AuthCard } from '@/components/auth/AuthCard'
import { Cody } from '@/components/cody/Cody'
import { TopNavbar } from '@/components/layout/top-navbar'
import { ApiError } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { safeRedirect } from '@/lib/safeRedirect'
import { useAuthStore } from '@/stores/useAuthStore'

// 品牌标志（next/image，1024×1024 源图按 64px 呈现）：白名单不允许新增共享组件文件，
// 登录/注册两页各自内联同一份结构。
function BrandMark() {
    return (
        <Image
            src="/brand-icon.png"
            alt="Code Scalpel"
            width={64}
            height={64}
            priority
            className="absolute left-1/2 top-0 z-10 h-16 w-16 -translate-x-1/2 -translate-y-1/2"
        />
    )
}

// 与 AuthCard 比例一致的骨架（标题/副标题/两个输入框/主按钮），
// useSearchParams 挂起期间不留空背景；纯装饰，对读屏隐藏。
function AuthCardSkeleton() {
    return (
        <div className="cs-auth-bg flex flex-1 items-center justify-center px-4 py-12 sm:py-16" aria-hidden="true">
            <div className="relative w-full max-w-md">
                <div className="absolute left-1/2 top-0 z-10 h-16 w-16 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-2xl bg-muted" />
                <div className="w-full rounded-xl border border-border/60 bg-card shadow-hf">
                    <div className="flex flex-col items-center space-y-2 p-5 pt-14">
                        <div className="h-7 w-28 animate-pulse rounded-md bg-muted" />
                        <div className="h-4 w-44 animate-pulse rounded-md bg-muted" />
                    </div>
                    <div className="space-y-4 p-5 pt-2">
                        <div className="h-4 w-16 animate-pulse rounded-md bg-muted" />
                        <div className="h-11 animate-pulse rounded-md bg-muted" />
                        <div className="h-4 w-16 animate-pulse rounded-md bg-muted" />
                        <div className="h-11 animate-pulse rounded-md bg-muted" />
                        <div className="h-11 animate-pulse rounded-lg bg-muted" />
                    </div>
                </div>
            </div>
        </div>
    )
}

function LoginForm() {
    const { t } = useI18n()
    const searchParams = useSearchParams()
    // R3（task 202607120521，已亲验）：redirect 必须经 safeRedirect 白名单校验，只放行站内相对路径
    // （`javascript:` / 协议相对 URL 曾导致认证后反射型 XSS 与外跳）；登录成功仍以
    // window.location.href 跳转安全路径，不得改成未校验直跳或 router push。
    const redirect = safeRedirect(searchParams.get('redirect'))
    const { login, isLoading } = useAuthStore()
    const [identifier, setIdentifier] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault()
        setError('')
        try {
            await login(identifier, password)
            window.location.href = redirect
        } catch (err) {
            if (err instanceof ApiError) setError(err.message)
            else setError(t('login.errorFallback'))
        }
    }

    return (
        <div className="cs-auth-bg flex flex-1 items-center justify-center px-4 py-12 sm:py-16">
            <div className="relative w-full max-w-md">
                <BrandMark />
                <AuthCard
                    className="pt-8"
                    title={<span className="block text-center text-2xl font-bold tracking-tight">{t('login.title')}</span>}
                    subtitle={<span className="block text-center">{t('login.subtitle')}</span>}
                    error={error || undefined}
                    footer={
                        <p className="w-full text-center text-sm text-muted-foreground">
                            {t('login.noAccount')}{' '}
                            <Link
                                href="/register"
                                className="rounded-sm font-medium text-primary underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                            >
                                {t('login.signUp')}
                            </Link>
                        </p>
                    }
                >
                    <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-3">
                        <div>
                            <label htmlFor="login-email" className="block text-sm font-medium text-foreground">
                                {t('login.email')}
                            </label>
                            <input
                                id="login-email"
                                type="text"
                                name="username"
                                autoCapitalize="none"
                                spellCheck={false}
                                required
                                autoFocus
                                value={identifier}
                                onChange={(event) => setIdentifier(event.target.value)}
                                className="form-input mt-1"
                                placeholder={t('login.email')}
                                autoComplete="username"
                            />
                        </div>

                        <div>
                            <label htmlFor="login-password" className="block text-sm font-medium text-foreground">
                                {t('login.password')}
                            </label>
                            <input
                                id="login-password"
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
                            className="btn-primary mt-2 w-full py-3 text-base"
                        >
                            {isLoading ? t('login.submitting') : t('login.submit')}
                        </button>
                    </form>
                </AuthCard>
            </div>
        </div>
    )
}

export default function LoginPage() {
    return (
        <main className="flex min-h-screen flex-col bg-background text-foreground">
            <TopNavbar />
            <Suspense fallback={<AuthCardSkeleton />}>
                <LoginForm />
            </Suspense>
            <Cody />
        </main>
    )
}
