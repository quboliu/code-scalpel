import { Network, Users } from 'lucide-react'

import type { HomeLandingCopy } from '@/components/home/copy'
import { ChipStack, FONT_DISPLAY } from '@/components/home/shared'

export function DualFormSection({ copy }: { copy: HomeLandingCopy['dualForm'] }) {
    return (
        <section className="mt-12 bg-[#16171A] text-white">
            <div
                className="mx-auto grid max-w-[1240px] grid-cols-2 items-center gap-14 px-10 py-[74px]
                    max-[900px]:grid-cols-1 max-[900px]:px-6
                    max-[640px]:!px-[18px]"
            >
                <div>
                    <div className="mb-5 text-[13px] font-bold uppercase tracking-[0.14em] text-[#FFD23F]">
                        {copy.eyebrow}
                    </div>
                    <h2 className={`${FONT_DISPLAY} text-[38px] font-bold leading-[1.22] tracking-[-0.02em] max-[640px]:!text-[32px]`}>
                        {copy.title1}
                        <span className="text-[#FFD23F]">{copy.human}</span>
                        {copy.mid}
                        <span className="text-[#22B8FF]">{copy.machine}</span>
                        {copy.end}
                    </h2>
                    <p className="mt-[22px] max-w-[520px] text-[16.5px] leading-[1.66] text-[#A7ADB5]">
                        {copy.description}
                    </p>
                </div>
                <div className="flex flex-col gap-[18px]">
                    <div className="rounded-2xl border border-[#2B2D32] bg-[#1C1D21] px-[26px] py-6">
                        <div className="mb-3.5 flex items-center gap-[11px]">
                            <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-[#FFD23F] text-[#16171A]">
                                <Users size={18} strokeWidth={1.8} />
                            </span>
                            <span className="text-[17px] font-bold">{copy.humanLabel}</span>
                        </div>
                        <ChipStack items={copy.humanChips} />
                    </div>
                    <div className="rounded-2xl border border-[#2B2D32] bg-[#1C1D21] px-[26px] py-6">
                        <div className="mb-3.5 flex items-center gap-[11px]">
                            <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-[#22B8FF] text-[#16171A]">
                                <Network size={18} strokeWidth={1.8} />
                            </span>
                            <span className="text-[17px] font-bold">{copy.machineLabel}</span>
                        </div>
                        <ChipStack items={copy.machineChips} mono />
                    </div>
                </div>
            </div>
        </section>
    )
}
