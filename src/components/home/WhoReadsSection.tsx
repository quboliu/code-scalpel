'use client'

import { ArrowRight, BookOpen, FileText, GitBranch, LayoutGrid, Network } from 'lucide-react'

import { useI18n } from '@/lib/i18n'
import { FeatureRow, FONT_DISPLAY } from '@/components/home/shared'

export function WhoReadsSection() {
    const { t } = useI18n()

    return (
        <section
            className="mx-auto max-w-[1240px] px-10 pb-5 pt-[88px]
                max-[900px]:px-6
                max-[640px]:!px-[18px]"
        >
            <h2 className={`${FONT_DISPLAY} mb-3.5 text-[40px] font-bold tracking-[-0.025em] max-[900px]:text-[34px]`}>
                {t('home.landing.whoTitle')}
            </h2>
            <p className="mb-[52px] max-w-[620px] text-[17px] text-[#5B6169]">{t('home.landing.whoSub')}</p>

            <div className="grid grid-cols-2 gap-11 max-[900px]:grid-cols-1">
                <div>
                    <div className="mb-[26px] flex items-start gap-5">
                        <div className="relative h-[82px] w-[92px] shrink-0">
                            <div
                                className="absolute inset-0 bg-[#FFD23F]"
                                style={{ borderRadius: '52% 48% 57% 43% / 48% 53% 47% 52%' }}
                            />
                            <svg viewBox="0 0 60 60" width="92" height="82" className="relative z-[1]" fill="none">
                                <circle cx="24" cy="21" r="9" stroke="#16171A" strokeWidth="2.4" />
                                <path d="M11 47 Q24 33 37 47" stroke="#16171A" strokeWidth="2.4" strokeLinecap="round" />
                                <rect x="34" y="24" width="17" height="22" rx="2.5" fill="#fff" stroke="#16171A" strokeWidth="2.2" />
                                <path d="M38 30h9M38 35h9M38 40h6" stroke="#16171A" strokeWidth="1.8" strokeLinecap="round" />
                            </svg>
                        </div>
                        <div>
                            <h3 className={`${FONT_DISPLAY} text-[26px] font-bold tracking-[-0.01em]`}>
                                {t('home.landing.humanTitle')}
                            </h3>
                            <p className="mt-2 text-base leading-[1.6] text-[#5B6169]">{t('home.landing.humanDesc')}</p>
                        </div>
                    </div>
                    <div className="mb-4 text-xs font-bold uppercase tracking-[0.12em] text-[#9AA0A8]">
                        {t('home.landing.keyCaps')}
                    </div>
                    <div className="flex flex-col gap-3.5">
                        <FeatureRow icon={<BookOpen size={15} strokeWidth={1.6} />}>{t('home.landing.humanF1')}</FeatureRow>
                        <FeatureRow icon={<GitBranch size={15} strokeWidth={1.6} />}>{t('home.landing.humanF2')}</FeatureRow>
                        <FeatureRow icon={<FileText size={15} strokeWidth={1.6} />}>{t('home.landing.humanF3')}</FeatureRow>
                    </div>
                </div>

                <div>
                    <div className="mb-[26px] flex items-start gap-5">
                        <div className="relative h-[82px] w-[92px] shrink-0">
                            <div
                                className="absolute inset-0 bg-[#22B8FF]"
                                style={{ borderRadius: '57% 43% 47% 53% / 52% 47% 53% 48%' }}
                            />
                            <svg viewBox="0 0 60 60" width="92" height="82" className="relative z-[1]" fill="none">
                                <circle cx="18" cy="20" r="6.5" fill="#fff" stroke="#16171A" strokeWidth="2.4" />
                                <circle cx="42" cy="16" r="6.5" fill="#fff" stroke="#16171A" strokeWidth="2.4" />
                                <circle cx="38" cy="42" r="6.5" fill="#fff" stroke="#16171A" strokeWidth="2.4" />
                                <circle cx="16" cy="43" r="5" fill="#16171A" />
                                <path d="M24 19 L35.5 16.6 M22.5 24 L34 38 M23 43 L31.5 42.5 M37 22 L38 35.5" stroke="#16171A" strokeWidth="2" />
                            </svg>
                        </div>
                        <div>
                            <h3 className={`${FONT_DISPLAY} text-[26px] font-bold tracking-[-0.01em]`}>LLM Agents</h3>
                            <p className="mt-2 text-base leading-[1.6] text-[#5B6169]">{t('home.landing.agentDesc')}</p>
                        </div>
                    </div>
                    <div className="mb-4 text-xs font-bold uppercase tracking-[0.12em] text-[#9AA0A8]">
                        {t('home.landing.keyCaps')}
                    </div>
                    <div className="flex flex-col gap-3.5">
                        <FeatureRow accent="#0B7FC4" background="#EAF6FF" icon={<Network size={15} strokeWidth={1.6} />}>
                            {t('home.landing.agentF1')}
                        </FeatureRow>
                        <FeatureRow accent="#0B7FC4" background="#EAF6FF" icon={<LayoutGrid size={15} strokeWidth={1.6} />}>
                            {t('home.landing.agentF2')}
                        </FeatureRow>
                        <FeatureRow accent="#0B7FC4" background="#EAF6FF" icon={<ArrowRight size={15} strokeWidth={1.6} />}>
                            {t('home.landing.agentF3')}
                        </FeatureRow>
                    </div>
                </div>
            </div>
        </section>
    )
}
