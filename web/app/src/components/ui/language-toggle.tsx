'use client'

import { Languages } from 'lucide-react'
import { useI18n } from '@/lib/i18n'

export function LanguageToggle() {
    const { locale, setLocale, t } = useI18n()

    return (
        <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(148,121,92,0.18)] bg-white/84 px-2.5 py-2 text-sm font-semibold text-slate-700 shadow-[0_10px_24px_rgba(21,33,42,0.05)]">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary-strong)]">
                <Languages className="h-4 w-4" />
            </span>
            <span className="hidden text-[11px] uppercase tracking-[0.12em] text-slate-500 sm:inline">{t('common.language')}</span>
            <button
                type="button"
                className={`rounded-full px-3 py-1.5 text-xs transition ${locale === 'en' ? 'bg-slate-950 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
                onClick={() => setLocale('en')}
            >
                {t('common.english')}
            </button>
            <button
                type="button"
                className={`rounded-full px-3 py-1.5 text-xs transition ${locale === 'zh' ? 'bg-slate-950 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
                onClick={() => setLocale('zh')}
            >
                {t('common.chinese')}
            </button>
        </div>
    )
}
