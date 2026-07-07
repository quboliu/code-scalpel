'use client'

import { Globe2 } from 'lucide-react'

import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const HOVER_TRANSITION =
    '[transition:border-color_180ms_ease,color_180ms_ease,background_180ms_ease,transform_180ms_ease,box-shadow_180ms_ease,gap_180ms_ease]'

export function LanguageToggle() {
    const { t, locale, setLocale } = useI18n()

    return (
        <button
            type="button"
            onClick={() => setLocale(locale === 'zh' ? 'en' : 'zh')}
            className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#E7E9EC] bg-transparent px-[13px] py-[7px] text-[13px] font-semibold text-[#16171A] hover:border-[#16171A]',
                HOVER_TRANSITION
            )}
        >
            <Globe2 size={14} strokeWidth={1.5} />
            {locale === 'zh' ? 'EN' : t('common.chinese')}
        </button>
    )
}
