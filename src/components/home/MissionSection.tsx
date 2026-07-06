'use client'

import { ArrowRight } from 'lucide-react'

import { useI18n } from '@/lib/i18n'
import { FONT_DISPLAY } from '@/components/home/shared'

export function MissionSection() {
    const { t } = useI18n()

    return (
        <section className="bg-[#16171A] text-white">
            <div
                className="mx-auto max-w-[1040px] px-10 py-[100px] text-center
                    max-[900px]:px-6
                    max-[640px]:!px-[18px]"
            >
                <div className="mb-6 text-[13px] font-bold uppercase tracking-[0.16em] text-[#FFD23F]">
                    {t('home.landing.closeEyebrow')}
                </div>
                <h2 className={`${FONT_DISPLAY} text-[42px] font-bold leading-[1.28] tracking-[-0.02em] max-[640px]:!text-[32px]`}>
                    {t('home.landing.closeTitleA')}
                    <br />
                    {t('home.landing.closeTitleB')}
                </h2>
                <p className="mx-auto mt-6 max-w-[560px] text-[17px] leading-[1.66] text-[#A7ADB5]">
                    {t('home.landing.closeDesc')}
                </p>
                <div className="mt-10 flex flex-wrap items-center justify-center gap-5">
                    <a
                        href="/codesets"
                        className="inline-flex items-center gap-[9px] rounded-full bg-white px-7 py-[15px] text-base font-bold text-[#16171A] no-underline [transition:transform_180ms_ease] hover:-translate-y-0.5"
                    >
                        {t('home.landing.closeCta1')}
                        <ArrowRight size={14} strokeWidth={1.9} />
                    </a>
                    <a
                        href="#top"
                        className="border-b border-[#4A4D53] pb-0.5 text-base font-semibold text-[#E7E9EC] no-underline"
                    >
                        {t('home.landing.closeCta2')}
                    </a>
                </div>
            </div>
        </section>
    )
}
