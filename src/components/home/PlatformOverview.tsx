'use client'

import { Activity, Code2, FileText, LayoutGrid, Network, Zap } from 'lucide-react'

import { useI18n } from '@/lib/i18n'
import { FONT_DISPLAY, PlatformCard } from '@/components/home/shared'

export function PlatformOverview() {
    const { t } = useI18n()

    return (
        <section id="platform" className="border-t border-[#EDEFF2] bg-[#F7F8F9]">
            <div
                className="mx-auto max-w-[1240px] px-10 py-[88px]
                    max-[900px]:px-6
                    max-[640px]:!px-[18px]"
            >
                <h2 className={`${FONT_DISPLAY} mb-3.5 text-[40px] font-bold tracking-[-0.025em] max-[900px]:text-[34px]`}>
                    {t('home.landing.platTitle')}
                </h2>
                <p className="mb-12 max-w-[620px] text-[17px] text-[#5B6169]">{t('home.landing.platSub')}</p>
                <div className="grid grid-cols-3 gap-5 max-[900px]:grid-cols-1">
                    <PlatformCard color="#3B82F6" Icon={Code2} title="Code">
                        {t('home.landing.platCode')}
                    </PlatformCard>
                    <PlatformCard color="#10B981" Icon={FileText} title="Articles">
                        {t('home.landing.platArticles')}
                    </PlatformCard>
                    <PlatformCard color="#8B5CF6" Icon={Network} title="Diagrams">
                        {t('home.landing.platDiagrams')}
                    </PlatformCard>
                    <PlatformCard color="#F43F5E" Icon={Zap} title="Tack">
                        {t('home.landing.platTack')}
                    </PlatformCard>
                    <PlatformCard color="#14B8A6" Icon={Activity} title="Monitor">
                        {t('home.landing.platMonitor')}
                    </PlatformCard>
                    <PlatformCard color="#EC4899" Icon={LayoutGrid} title="Market · Studio">
                        {t('home.landing.platMarket')}
                    </PlatformCard>
                </div>
            </div>
        </section>
    )
}
