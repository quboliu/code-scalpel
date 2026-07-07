import type { HomeLandingCopy } from '@/components/home/copy'
import { FONT_DISPLAY, FooterColumn, LogoMark } from '@/components/home/shared'

export function FooterSection({ copy }: { copy: HomeLandingCopy['footer'] }) {
    return (
        <footer className="border-t border-[#EDEFF2] bg-white">
            <div
                className="mx-auto grid max-w-[1240px] grid-cols-[1.4fr_1fr_1fr_1fr] gap-10 px-10 pb-10 pt-14
                    max-[900px]:grid-cols-1 max-[900px]:px-6
                    max-[640px]:!px-[18px]"
            >
                <div>
                    <div className="mb-4 flex items-center gap-2.5">
                        <LogoMark size={28} />
                        <span className={`${FONT_DISPLAY} text-[17px] font-bold`}>Code Scalpel</span>
                    </div>
                    <p className="max-w-[300px] text-[14.5px] leading-[1.6] text-[#8A9099]">
                        {copy.tagline}
                    </p>
                </div>
                <FooterColumn
                    title={copy.productTitle}
                    links={[
                        ['Code', '#capabilities'],
                        ['Diagrams', '#diagrams'],
                        ['Tack', '#tack'],
                        ['Monitor · Market · Studio', '#platform'],
                    ]}
                />
                <FooterColumn
                    title={copy.humanTitle}
                    links={[
                        [copy.humanLinks[0], '#capabilities'],
                        [copy.humanLinks[1], '#capabilities'],
                        [copy.humanLinks[2], '#capabilities'],
                    ]}
                />
                <FooterColumn
                    title={copy.agentTitle}
                    links={[
                        [copy.agentLinks[0], '#capabilities'],
                        [copy.agentLinks[1], '#capabilities'],
                        [copy.agentLinks[2], '#capabilities'],
                    ]}
                />
            </div>
            <div
                className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 border-t border-[#EDEFF2] px-10 pb-10 pt-[22px]
                    max-[900px]:px-6
                    max-[640px]:!items-start max-[640px]:!px-[18px] max-[640px]:flex-col"
            >
                <span className="text-[13.5px] text-[#9AA0A8]">© 2026 Code Scalpel</span>
                <span className="text-[13.5px] text-[#9AA0A8]">{copy.motto}</span>
            </div>
        </footer>
    )
}
