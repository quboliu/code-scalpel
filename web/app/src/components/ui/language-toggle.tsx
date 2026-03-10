'use client'

import { Languages } from 'lucide-react'
import { useI18n } from '@/lib/i18n'

export function LanguageToggle() {
    const { locale, setLocale, t } = useI18n()

    return (
        <div className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700">
            <Languages className="h-4 w-4 text-slate-500" />
            <span className="text-xs uppercase tracking-[0.08em] text-slate-500">{t('common.language')}</span>
            <button
                type="button"
                className={`rounded-lg px-2 py-1 transition ${locale === 'en' ? 'bg-primary-100 text-primary-800' : 'hover:bg-slate-100'}`}
                onClick={() => setLocale('en')}
            >
                {t('common.english')}
            </button>
            <button
                type="button"
                className={`rounded-lg px-2 py-1 transition ${locale === 'zh' ? 'bg-primary-100 text-primary-800' : 'hover:bg-slate-100'}`}
                onClick={() => setLocale('zh')}
            >
                {t('common.chinese')}
            </button>
        </div>
    )
}
