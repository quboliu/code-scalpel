import { Zap } from 'lucide-react'

import type { HomeLandingCopy } from '@/components/home/copy'
import { FONT_DISPLAY, IconBlock, ProductIllustration } from '@/components/home/shared'

export function TackSection({ copy }: { copy: HomeLandingCopy['tack'] }) {
    return (
        <section
            id="tack"
            className="mx-auto grid max-w-[1240px] grid-cols-2 items-center gap-16 px-10 py-[88px]
                max-[900px]:grid-cols-1 max-[900px]:gap-8 max-[900px]:px-6
                max-[640px]:!px-[18px]"
        >
            <div>
                <div className="mb-4 flex items-center gap-3">
                    <IconBlock color="#F43F5E" Icon={Zap} size={34} iconSize={17} />
                    <h2 className={`${FONT_DISPLAY} text-[32px] font-bold tracking-[-0.02em]`}>{copy.title}</h2>
                </div>
                <p className="mb-7 text-[17.5px] leading-[1.62] text-[#5B6169]">{copy.description}</p>
                <div className="grid grid-cols-2 gap-3 max-[640px]:grid-cols-1">
                    {copy.cards.map((card) => (
                        <div key={card.title} className="rounded-xl border border-[#E7E9EC] px-[18px] py-4">
                            <div className="text-base font-bold">{card.title}</div>
                            <div className="mt-1 text-[13.5px] text-[#8A9099]">{card.description}</div>
                        </div>
                    ))}
                </div>
            </div>
            <div className="min-w-0">
                <ProductIllustration name="skills" copy={copy.illustration} />
            </div>
        </section>
    )
}
