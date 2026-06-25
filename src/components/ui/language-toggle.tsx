'use client'

import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export function LanguageToggle({ className }: { className?: string }) {
    const { locale, setLocale, t } = useI18n()

    return (
        <div className={cn('inline-flex items-center rounded-full border border-border bg-background p-0.5', className)}>
            <button
                type="button"
                className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-150',
                    locale === 'en' ? 'bg-foreground text-background shadow-sm' : 'text-muted-foreground hover:text-foreground'
                )}
                onClick={() => setLocale('en')}
            >
                EN
            </button>
            <button
                type="button"
                className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-150',
                    locale === 'zh' ? 'bg-foreground text-background shadow-sm' : 'text-muted-foreground hover:text-foreground'
                )}
                onClick={() => setLocale('zh')}
            >
                {t('common.chinese')}
            </button>
        </div>
    )
}
