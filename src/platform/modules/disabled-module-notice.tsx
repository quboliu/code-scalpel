'use client'

import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'

/**
 * 模块禁用通知（P18）：amber 卡片 + 亮色设计语言。
 * 文案全部走 messages 的 moduleDisabled.*（六语言），组件内不再有内联 zh ? ... : ...。
 * from 必须是上游（server page）已经 safeRedirect() 归一过的站内路径。
 */
export function DisabledModuleNotice({ labelKey, from }: { labelKey?: string; from?: string }) {
    const { t } = useI18n()
    const moduleLabel = labelKey ? t(labelKey) : t('moduleDisabled.genericModule')
    const retryPath = from ?? '/codesets'

    return (
        <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-background px-4">
            <section
                data-testid="module-disabled-notice"
                className="w-full max-w-md rounded-xl border border-black/[0.08] bg-white p-6 text-center shadow-sm"
            >
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                    <AlertTriangle className="h-5 w-5" aria-hidden />
                </div>
                <h1 className="mt-4 text-lg font-semibold text-neutral-950">{t('moduleDisabled.title')}</h1>
                <p className="mt-2 text-sm leading-6 text-neutral-500">
                    {t('moduleDisabled.description', { module: moduleLabel })}
                </p>
                <p data-testid="module-disabled-from" className="mt-2 break-all text-xs leading-5 text-neutral-400">
                    {t('moduleDisabled.requestedPath', { path: retryPath })}
                </p>
                <div className="mt-5 flex flex-col items-center gap-2.5">
                    <Button asChild>
                        <Link href="/codesets">{t('moduleDisabled.backToCodesets')}</Link>
                    </Button>
                    <Link href={retryPath} className="text-sm text-blue-600 hover:underline dark:text-blue-400">
                        {t('moduleDisabled.retry')}
                    </Link>
                    <Link href="/" className="text-sm text-neutral-500 hover:underline">
                        {t('moduleDisabled.backHome')}
                    </Link>
                </div>
            </section>
        </main>
    )
}
