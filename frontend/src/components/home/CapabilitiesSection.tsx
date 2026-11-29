import { Code2 } from 'lucide-react'

import type { HomeLandingCopy } from '@/components/home/copy'
import { BulletList, FONT_DISPLAY, IconBlock, ProductIllustration } from '@/components/home/shared'

export function CapabilitiesSection({ copy }: { copy: HomeLandingCopy['capabilities'] }) {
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
                    {copy.title}
                </h2>
            </div>
            <p className="mb-16 max-w-[620px] text-[17px] text-[#5B6169]">{copy.subtitle}</p>

            <div className="mb-[104px] max-[900px]:mb-20 grid grid-cols-[0.9fr_1.1fr] items-center gap-16 max-[900px]:grid-cols-1 max-[900px]:gap-8">
                <div>
                    <div className="mb-4 text-sm font-bold tracking-[0.08em] text-[#3B82F6]">
                        {copy.sections[0].kicker}
                    </div>
                    <h3 className={`${FONT_DISPLAY} text-[34px] font-bold leading-[1.18] tracking-[-0.02em]`}>
                        {copy.sections[0].title}
                    </h3>
                    <p className="mt-[18px] text-[17.5px] leading-[1.62] text-[#5B6169]">{copy.sections[0].description}</p>
                    <BulletList
                        color="#3B82F6"
                        items={copy.sections[0].features}
                    />
                </div>
                <div className="min-w-0">
                    <ProductIllustration name="architecture" copy={copy.sections[0].illustration} />
                </div>
            </div>

            <div className="mb-[104px] max-[900px]:mb-20 grid grid-cols-[1.1fr_0.9fr] items-center gap-16 max-[900px]:grid-cols-1 max-[900px]:gap-8">
                <div className="min-[901px]:col-start-2 min-[901px]:row-start-1">
                    <div className="mb-4 text-sm font-bold tracking-[0.08em] text-[#22B8FF]">
                        {copy.sections[1].kicker}
                    </div>
                    <h3 className={`${FONT_DISPLAY} text-[34px] font-bold leading-[1.18] tracking-[-0.02em]`}>
                        {copy.sections[1].title}
                    </h3>
                    <p className="mt-[18px] text-[17.5px] leading-[1.62] text-[#5B6169]">{copy.sections[1].description}</p>
                    <BulletList
                        color="#22B8FF"
                        items={copy.sections[1].features}
                    />
                </div>
                <div className="min-w-0 min-[901px]:col-start-1 min-[901px]:row-start-1">
                    <ProductIllustration name="graph" copy={copy.sections[1].illustration} />
                </div>
            </div>

            <div className="grid grid-cols-[0.9fr_1.1fr] items-center gap-16 max-[900px]:grid-cols-1 max-[900px]:gap-8">
                <div>
                    <div className="mb-4 text-sm font-bold tracking-[0.08em] text-[#34C759]">
                        {copy.sections[2].kicker}
                    </div>
                    <h3 className={`${FONT_DISPLAY} text-[34px] font-bold leading-[1.18] tracking-[-0.02em]`}>
                        {copy.sections[2].title}
                    </h3>
                    <p className="mt-[18px] text-[17.5px] leading-[1.62] text-[#5B6169]">{copy.sections[2].description}</p>
                    <BulletList
                        color="#34C759"
                        items={copy.sections[2].features}
                    />
                </div>
                <div className="min-w-0">
                    <ProductIllustration name="studio" copy={copy.sections[2].illustration} />
                </div>
            </div>
        </section>
    )
}
