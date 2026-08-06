'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Check, X } from 'lucide-react'
import { AuthCard } from '@/components/auth/AuthCard'
import { Cody } from '@/components/cody/Cody'
import { TopNavbar } from '@/components/layout/top-navbar'
import { ApiError } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/useAuthStore'

// 字段级本地校验错误：只承载提交前校验结果，API 错误一律走 AuthCard 的 error 槽，
// 不标到任何单个字段上。
type FieldErrors = {
    displayName?: string
    password?: string
    confirm?: string
}

// 品牌标志（next/image，1024×1024 源图按 64px 呈现）：与登录页同一份结构。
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

export default function RegisterPage() {
    const { t } = useI18n()
    const { register, isLoading } = useAuthStore()
    const [displayName, setDisplayName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [error, setError] = useState('')
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

    // 确认密码匹配状态：空值不表态（不误报“匹配”），非空时文字 + 图标双编码，
    // 经 aria-live 容器向读屏传达变化。
    const hasConfirm = confirmPassword.length > 0
    const confirmMatches = hasConfirm && password === confirmPassword

    const clearFieldError = (field: keyof FieldErrors) =>
        setFieldErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev))

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault()
        setError('')
        const nextFieldErrors: FieldErrors = {}
        if (displayName.trim().length < 2) nextFieldErrors.displayName = t('register.error.displayNameLength')
        if (password.length < 8) nextFieldErrors.password = t('register.error.passwordLength')
        if (password !== confirmPassword) nextFieldErrors.confirm = t('register.error.passwordMismatch')
        setFieldErrors(nextFieldErrors)
        if (Object.keys(nextFieldErrors).length > 0) return
        try {
            await register(email, password, displayName.trim())
            window.location.href = '/codesets'
        } catch (err) {
            if (err instanceof ApiError) setError(err.message)
            else setError(t('register.error.fallback'))
        }
    }

    return (
        <main className="flex min-h-screen flex-col bg-background text-foreground">
            <TopNavbar />
            <div className="cs-auth-bg flex flex-1 items-center justify-center px-4 py-12 sm:py-16">
                <div className="relative w-full max-w-md">
                    <BrandMark />
                    <AuthCard
                        className="pt-8"
                        title={<span className="block text-center text-2xl font-bold tracking-tight">{t('register.title')}</span>}
                        subtitle={<span className="block text-center">{t('register.subtitle')}</span>}
                        error={error || undefined}
                        footer={
                            <p className="w-full text-center text-sm text-muted-foreground">
                                {t('register.haveAccount')}{' '}
                                <Link
                                    href="/login"
                                    className="rounded-sm font-medium text-primary underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                                >
                                    {t('register.logIn')}
                                </Link>
                            </p>
                        }
                    >
                        <form onSubmit={handleSubmit} className="flex flex-col gap-6 pt-3">
                            {/* 资料区：display name + email，sm 起两栏、手机单栏 */}
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <label htmlFor="register-displayName" className="block text-sm font-medium text-foreground">
                                        {t('register.displayName')}
                                    </label>
                                    <input
                                        id="register-displayName"
                                        type="text"
                                        required
                                        autoFocus
                                        value={displayName}
                                        onChange={(event) => {
                                            setDisplayName(event.target.value)
                                            clearFieldError('displayName')
                                        }}
                                        className="form-input mt-1"
                                        placeholder={t('register.displayNamePlaceholder')}
                                        autoComplete="name"
                                        aria-invalid={fieldErrors.displayName ? true : undefined}
                                        aria-describedby={fieldErrors.displayName ? 'register-displayName-error' : undefined}
                                    />
                                    {fieldErrors.displayName ? (
                                        <p id="register-displayName-error" className="mt-1 text-xs text-destructive">
                                            {fieldErrors.displayName}
                                        </p>
                                    ) : null}
                                </div>

                                <div>
                                    <label htmlFor="register-email" className="block text-sm font-medium text-foreground">
                                        {t('register.email')}
                                    </label>
                                    <input
                                        id="register-email"
                                        type="email"
                                        required
                                        value={email}
                                        onChange={(event) => setEmail(event.target.value)}
                                        className="form-input mt-1"
                                        placeholder={t('register.emailPlaceholder')}
                                        autoComplete="email"
                                    />
                                </div>
                            </div>

                            {/* 密码区：password + confirm，与资料区以分隔线区分，sm 起两栏、手机单栏 */}
                            <div className="grid gap-4 border-t border-border/60 pt-5 sm:grid-cols-2">
                                <div>
                                    <label htmlFor="register-password" className="block text-sm font-medium text-foreground">
                                        {t('register.password')}
                                    </label>
                                    <input
                                        id="register-password"
                                        type="password"
                                        required
                                        value={password}
                                        onChange={(event) => {
                                            setPassword(event.target.value)
                                            clearFieldError('password')
                                            // password 一变，既有 confirm 校验结论即过期，
                                            // 一并清除，避免残留失配/invalid 状态
                                            clearFieldError('confirm')
                                        }}
                                        className="form-input mt-1"
                                        placeholder={t('register.passwordPlaceholder')}
                                        autoComplete="new-password"
                                        aria-invalid={fieldErrors.password ? true : undefined}
                                        aria-describedby={cn(
                                            fieldErrors.password && 'register-password-error',
                                            'register-password-rule',
                                        )}
                                    />
                                    {fieldErrors.password ? (
                                        <p id="register-password-error" className="mt-1 text-xs text-destructive">
                                            {fieldErrors.password}
                                        </p>
                                    ) : null}
                                    {/* 密码规则始终可见，非出错才出现 */}
                                    <p id="register-password-rule" className="mt-1 text-xs text-muted-foreground">
                                        {t('register.passwordHint')}
                                    </p>
                                </div>

                                <div>
                                    <label htmlFor="register-confirmPassword" className="block text-sm font-medium text-foreground">
                                        {t('register.confirm')}
                                    </label>
                                    <input
                                        id="register-confirmPassword"
                                        type="password"
                                        required
                                        value={confirmPassword}
                                        onChange={(event) => {
                                            setConfirmPassword(event.target.value)
                                            clearFieldError('confirm')
                                        }}
                                        className="form-input mt-1"
                                        placeholder={t('register.confirmPasswordPlaceholder')}
                                        autoComplete="new-password"
                                        aria-invalid={fieldErrors.confirm ? true : undefined}
                                        aria-describedby={
                                            fieldErrors.confirm
                                                ? 'register-confirm-error'
                                                : hasConfirm
                                                  ? 'register-confirm-status'
                                                  : undefined
                                        }
                                    />
                                    {/* min-h-5 预留行高，状态出现/消失不引起布局抖动；同一时刻只渲染一个
                                        状态节点：提交错误优先（精确 describedby 关联），否则为非空输入的
                                        匹配/不匹配 live 状态，二者互斥避免同一错误重复播报 */}
                                    <div className="mt-1 min-h-5" aria-live="polite">
                                        {fieldErrors.confirm ? (
                                            <p
                                                id="register-confirm-error"
                                                className="flex items-center gap-1 text-xs text-destructive"
                                            >
                                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                                {fieldErrors.confirm}
                                            </p>
                                        ) : hasConfirm ? (
                                            <p
                                                id="register-confirm-status"
                                                className={cn(
                                                    'flex items-center gap-1 text-xs',
                                                    confirmMatches ? 'text-[hsl(var(--success))]' : 'text-destructive',
                                                )}
                                            >
                                                {confirmMatches ? (
                                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                                ) : (
                                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                                )}
                                                {confirmMatches
                                                    ? t('register.error.passwordMatch')
                                                    : t('register.error.passwordMismatch')}
                                            </p>
                                        ) : null}
                                    </div>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={isLoading}
                                className="btn-primary w-full py-3 text-base"
                            >
                                {isLoading ? t('register.submitting') : t('register.submit')}
                            </button>
                        </form>
                    </AuthCard>
                </div>
            </div>
            <Cody />
        </main>
    )
}
