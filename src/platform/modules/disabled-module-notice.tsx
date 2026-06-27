'use client'

import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'

export function DisabledModuleNotice({ labelKey }: { labelKey?: string }) {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const label = labelKey ? t(labelKey) : zh ? '该模块' : 'This module'

    return (
        <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-neutral-50 px-4">
            <section className="w-full max-w-md rounded-xl border border-black/[0.08] bg-white p-6 text-center shadow-sm">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                    <AlertTriangle className="h-5 w-5" />
                </div>
                <h1 className="mt-4 text-lg font-semibold text-neutral-950">
                    {zh ? '模块未启用' : 'Module disabled'}
                </h1>
                <p className="mt-2 text-sm leading-6 text-neutral-500">
                    {zh
                        ? `${label} 当前被功能开关关闭。`
                        : `${label} is currently disabled by feature flags.`}
                </p>
                <Button asChild className="mt-5">
                    <Link href="/">{zh ? '返回首页' : 'Back home'}</Link>
                </Button>
            </section>
        </main>
    )
}
