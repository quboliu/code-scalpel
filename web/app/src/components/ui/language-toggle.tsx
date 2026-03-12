'use client'

import { Languages } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export function LanguageToggle({ className }: { className?: string }) {
    const { locale, setLocale, t } = useI18n()

    return (
        <div className={cn('inline-flex items-center gap-1 rounded-md border bg-muted p-1', className)}>
            <Languages className="mx-1 h-3.5 w-3.5 text-muted-foreground" />
            <button
                type="button"
                className={cn(
                    'rounded-sm px-2 py-1 text-xs font-medium transition-colors',
                    locale === 'en' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                )}
                onClick={() => setLocale('en')}
            >
                EN
            </button>
            <button
                type="button"
                className={cn(
                    'rounded-sm px-2 py-1 text-xs font-medium transition-colors',
                    locale === 'zh' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                )}
                onClick={() => setLocale('zh')}
            >
                {t('common.chinese')}
            </button>
        </div>
    )
}
