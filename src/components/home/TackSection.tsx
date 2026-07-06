'use client'

import { Zap } from 'lucide-react'

import { useI18n } from '@/lib/i18n'
import { Blob, FONT_DISPLAY, IconBlock, ScreenshotFrame } from '@/components/home/shared'

export function TackSection() {
    const { t } = useI18n()

    const cards = [
        ['Skills', t('home.landing.tackSkills')],
        ['Tools', t('home.landing.tackTools')],
        ['Workflows', t('home.landing.tackWorkflows')],
        ['Memory', t('home.landing.tackMemory')],
        ['Hooks', t('home.landing.tackHooks')],
        ['LLM Config', t('home.landing.tackLlm')],
    ] as const

    return (
        <section
            id="tack"
            className="mx-auto grid max-w-[1240px] grid-cols-2 items-center gap-16 px-10 py-[88px]
                max-[900px]:grid-cols-1 max-[900px]:px-6
                max-[640px]:!px-[18px]"
        >
            <div>
                <div className="mb-4 flex items-center gap-3">
                    <IconBlock color="#F43F5E" Icon={Zap} size={34} iconSize={17} />
                    <h2 className={`${FONT_DISPLAY} text-[32px] font-bold tracking-[-0.02em]`}>{t('home.landing.tackTitle')}</h2>
                </div>
                <p className="mb-7 text-[17.5px] leading-[1.62] text-[#5B6169]">{t('home.landing.tackDesc')}</p>
                <div className="grid grid-cols-2 gap-3 max-[640px]:grid-cols-1">
                    {cards.map(([title, description]) => (
                        <div key={title} className="rounded-xl border border-[#E7E9EC] px-[18px] py-4">
                            <div className="text-base font-bold">{title}</div>
                            <div className="mt-1 text-[13.5px] text-[#8A9099]">{description}</div>
                        </div>
                    ))}
                </div>
            </div>
            <div className="relative">
                <Blob
                    color="#FFD23F"
                    style={{
                        right: '-4%',
                        bottom: '-8%',
                        width: '44%',
                        height: '56%',
                        borderRadius: '52% 48% 57% 43% / 48% 53% 47% 52%',
                        opacity: 0.7,
                    }}
                />
                <ScreenshotFrame src="/homepage-design/skills.png" alt="Agent skills" />
            </div>
        </section>
    )
}
