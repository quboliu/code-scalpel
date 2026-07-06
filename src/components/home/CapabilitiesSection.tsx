'use client'

import { Code2 } from 'lucide-react'

import { useI18n } from '@/lib/i18n'
import { Blob, BulletList, FONT_DISPLAY, IconBlock, ScreenshotFrame } from '@/components/home/shared'

export function CapabilitiesSection() {
    const { t } = useI18n()

    return (
        <section
            id="capabilities"
            className="mx-auto max-w-[1240px] px-10 pb-5 pt-24
                max-[900px]:px-6
                max-[640px]:!px-[18px]"
        >
            <div className="mb-3.5 flex items-center gap-3.5">
                <IconBlock color="#3B82F6" Icon={Code2} size={36} iconSize={19} />
                <h2 className={`${FONT_DISPLAY} text-[40px] font-bold tracking-[-0.025em] max-[900px]:text-[34px]`}>
                    {t('home.landing.capTitle')}
                </h2>
            </div>
            <p className="mb-16 max-w-[620px] text-[17px] text-[#5B6169]">{t('home.landing.capSub')}</p>

            <div className="mb-[104px] grid grid-cols-[0.9fr_1.1fr] items-center gap-16 max-[900px]:grid-cols-1">
                <div>
                    <div className="mb-4 text-sm font-bold tracking-[0.08em] text-[#3B82F6]">
                        {t('home.landing.cap1Kicker')}
                    </div>
                    <h3 className={`${FONT_DISPLAY} text-[34px] font-bold leading-[1.18] tracking-[-0.02em]`}>
                        {t('home.landing.cap1Title')}
                    </h3>
                    <p className="mt-[18px] text-[17.5px] leading-[1.62] text-[#5B6169]">{t('home.landing.cap1Desc')}</p>
                    <BulletList
                        color="#3B82F6"
                        items={[t('home.landing.cap1F1'), t('home.landing.cap1F2'), t('home.landing.cap1F3')]}
                    />
                </div>
                <div className="relative">
                    <Blob
                        color="#FFD23F"
                        style={{
                            right: '-3%',
                            top: '-6%',
                            width: '46%',
                            height: '60%',
                            borderRadius: '52% 48% 60% 40% / 45% 50% 50% 55%',
                            opacity: 0.7,
                        }}
                    />
                    <ScreenshotFrame src="/homepage-design/profile.png" alt="Project profile" withBar />
                </div>
            </div>

            <div className="mb-[104px] grid grid-cols-[1.1fr_0.9fr] items-center gap-16 max-[900px]:grid-cols-1">
                <div className="relative order-1 max-[900px]:order-none">
                    <Blob
                        color="#22B8FF"
                        style={{
                            left: '-4%',
                            bottom: '-6%',
                            width: '46%',
                            height: '58%',
                            borderRadius: '58% 42% 47% 53% / 52% 45% 55% 48%',
                            opacity: 0.7,
                        }}
                    />
                    <ScreenshotFrame src="/homepage-design/graph.png" alt="Knowledge graph" withBar />
                </div>
                <div className="order-2 max-[900px]:order-none">
                    <div className="mb-4 text-sm font-bold tracking-[0.08em] text-[#22B8FF]">
                        {t('home.landing.cap2Kicker')}
                    </div>
                    <h3 className={`${FONT_DISPLAY} text-[34px] font-bold leading-[1.18] tracking-[-0.02em]`}>
                        {t('home.landing.cap2Title')}
                    </h3>
                    <p className="mt-[18px] text-[17.5px] leading-[1.62] text-[#5B6169]">{t('home.landing.cap2Desc')}</p>
                    <BulletList
                        color="#22B8FF"
                        items={[t('home.landing.cap2F1'), t('home.landing.cap2F2'), t('home.landing.cap2F3')]}
                    />
                </div>
            </div>

            <div className="grid grid-cols-[0.9fr_1.1fr] items-center gap-16 max-[900px]:grid-cols-1">
                <div>
                    <div className="mb-4 text-sm font-bold tracking-[0.08em] text-[#34C759]">
                        {t('home.landing.cap3Kicker')}
                    </div>
                    <h3 className={`${FONT_DISPLAY} text-[34px] font-bold leading-[1.18] tracking-[-0.02em]`}>
                        {t('home.landing.cap3Title')}
                    </h3>
                    <p className="mt-[18px] text-[17.5px] leading-[1.62] text-[#5B6169]">{t('home.landing.cap3Desc')}</p>
                    <BulletList
                        color="#34C759"
                        items={[t('home.landing.cap3F1'), t('home.landing.cap3F2'), t('home.landing.cap3F3')]}
                    />
                </div>
                <div className="relative">
                    <Blob
                        color="#34D07A"
                        style={{
                            right: '-3%',
                            bottom: '-6%',
                            width: '44%',
                            height: '58%',
                            borderRadius: '52% 48% 40% 60% / 55% 45% 55% 45%',
                            opacity: 0.7,
                        }}
                    />
                    <ScreenshotFrame src="/homepage-design/studio.png" alt="Studio workbench" withBar />
                </div>
            </div>
        </section>
    )
}
