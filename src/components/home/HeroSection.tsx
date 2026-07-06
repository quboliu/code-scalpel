'use client'

import { Activity, ArrowRight, Code2, FileText, Globe2, LayoutGrid, Network, PenTool, Zap } from 'lucide-react'

import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { FONT_DISPLAY, HeroIllustration, HOVER_TRANSITION, IconBlock, LogoMark, NavLink } from '@/components/home/shared'

export function HeroSection() {
    const { t, locale, setLocale } = useI18n()

    return (
        <>
            <header className="sticky top-0 z-50 border-b border-[#EDEFF2] bg-[rgba(255,255,255,0.88)] backdrop-blur-[12px]">
                <div
                    className="mx-auto flex h-[66px] max-w-[1240px] items-center justify-between gap-6 px-10
                        max-[1120px]:gap-3.5 max-[1120px]:px-6
                        max-[900px]:h-auto max-[900px]:min-h-[66px] max-[900px]:flex-wrap max-[900px]:py-2.5
                        max-[640px]:!px-[18px]"
                >
                    <a href="#top" className="flex shrink-0 items-center gap-[11px] text-inherit no-underline">
                        <LogoMark />
                        <span className={`${FONT_DISPLAY} text-[19px] font-bold tracking-[-0.02em]`}>Code Scalpel</span>
                    </a>

                    <nav
                        className="flex items-center gap-1
                            max-[1120px]:max-w-[54vw] max-[1120px]:overflow-x-auto max-[1120px]:[scrollbar-width:none] max-[1120px]:[&::-webkit-scrollbar]:hidden
                            max-[900px]:order-3 max-[900px]:w-full max-[900px]:!max-w-none max-[900px]:pb-1"
                    >
                        <NavLink href="#capabilities" label="Code" color="#3B82F6" Icon={Code2} />
                        <NavLink href="#platform" label="Articles" color="#10B981" Icon={FileText} />
                        <NavLink href="#diagrams" label="Diagrams" color="#8B5CF6" Icon={Network} />
                        <NavLink href="#tack" label="Tack" color="#F43F5E" Icon={Zap} />
                        <NavLink href="#platform" label="Monitor" color="#14B8A6" Icon={Activity} />
                        <NavLink href="#platform" label="Market" color="#EC4899" Icon={LayoutGrid} />
                        <NavLink href="#platform" label="Studio" color="#64748B" Icon={PenTool} />
                    </nav>

                    <div className="flex shrink-0 items-center gap-[13px] max-[1120px]:gap-2 max-[640px]:w-full max-[640px]:justify-between">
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
                        <a href="#top" className="text-[14.5px] font-medium text-[#5B6169] no-underline max-[640px]:hidden">
                            {t('home.landing.navDocs')}
                        </a>
                        <a
                            href="/login?redirect=/codesets"
                            className={cn(
                                'inline-flex items-center gap-[7px] whitespace-nowrap rounded-full bg-[#16171A] px-[17px] py-[9px] text-sm font-semibold text-white no-underline hover:bg-black hover:-translate-y-px',
                                HOVER_TRANSITION
                            )}
                        >
                            {t('home.landing.navOpen')}
                            <ArrowRight size={13} strokeWidth={1.9} />
                        </a>
                    </div>
                </div>
            </header>

            <section
                id="top"
                className="mx-auto grid max-w-[1240px] grid-cols-[1.02fr_0.98fr] items-center gap-10 px-10 pb-10 pt-[78px]
                    max-[900px]:grid-cols-1 max-[900px]:px-6
                    max-[640px]:!px-[18px]"
            >
                <div>
                    <div className="mb-[26px] inline-flex items-center gap-[9px] rounded-full bg-[#F4F5F7] px-3.5 py-[7px] text-[13px] font-semibold text-[#5B6169]">
                        <span className="h-[7px] w-[7px] rounded-full bg-[#E85F2A]" />
                        {t('home.landing.heroBadge')}
                    </div>
                    <h1
                        className={`${FONT_DISPLAY} text-[54px] font-bold leading-[1.12] tracking-[-0.02em] text-[#16171A]
                            max-[900px]:text-[40px] max-[640px]:!text-[34px]`}
                    >
                        <span className="whitespace-nowrap max-[640px]:whitespace-normal">{t('home.landing.heroTitleA')}</span>
                        <br />
                        {t('home.landing.heroTitleB')}
                    </h1>
                    <p className="mt-[26px] max-w-[520px] text-[18.5px] leading-[1.62] text-[#5B6169]">
                        {t('home.landing.heroSub1')}
                        <b className="font-bold text-[#16171A]">{t('home.landing.heroBoldHuman')}</b>
                        {t('home.landing.heroSub2')}
                        <b className="font-bold text-[#16171A]">{t('home.landing.heroBoldAgent')}</b>
                        {t('home.landing.heroSub3')}
                    </p>
                    <div className="mt-[34px] flex flex-wrap items-center gap-[22px]">
                        <a
                            href="/codesets"
                            className="inline-flex items-center gap-[9px] rounded-full bg-[#16171A] px-[26px] py-[15px] text-base font-semibold text-white no-underline shadow-[0_6px_18px_rgba(22,23,26,0.18)] [transition:transform_180ms_ease,box-shadow_180ms_ease] hover:-translate-y-0.5 hover:shadow-[0_10px_26px_rgba(22,23,26,0.25)]"
                        >
                            <IconBlock color="#3B82F6" Icon={Code2} size={20} iconSize={12} />
                            {t('home.landing.heroCta1')}
                        </a>
                        <a
                            href="/codesets"
                            className={cn(
                                'inline-flex items-center gap-2 text-base font-bold text-[#16171A] no-underline hover:gap-3',
                                HOVER_TRANSITION
                            )}
                        >
                            {t('home.landing.heroCta2')}
                            <ArrowRight size={15} strokeWidth={1.9} />
                        </a>
                    </div>
                </div>

                <HeroIllustration />
            </section>
        </>
    )
}
