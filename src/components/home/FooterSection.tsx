import type { HomeLandingCopy } from '@/components/home/copy'
import { FONT_DISPLAY, FooterColumn, homeTokens, LogoMark } from '@/components/home/shared'

export function FooterSection({ copy }: { copy: HomeLandingCopy['footer'] }) {
    return (
        <footer className="border-t border-[#EDEFF2] bg-white">
            <div
                className={`${homeTokens.layout.container} ${homeTokens.layout.gutterX} grid grid-cols-[1.4fr_1fr_1fr_1fr] gap-10 pb-10 pt-14
                    max-[900px]:grid-cols-1`}
            >
                <div>
                    <div className="mb-4 flex items-center gap-2.5">
                        <LogoMark size={28} />
                        <span className={`${FONT_DISPLAY} text-[17px] font-bold`}>Code Scalpel</span>
                    </div>
                    {/* #8A9099 亮底对比度不足（≈3.4:1），收敛到 bodyText token（≈7:1，AA） */}
                    <p className="max-w-[300px] text-[14.5px] leading-[1.6] text-[#5B6169]">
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
                className={`${homeTokens.layout.container} ${homeTokens.layout.gutterX} flex flex-wrap items-center justify-between gap-3 border-t border-[#EDEFF2] pb-10 pt-[22px]
                    max-[640px]:!items-start max-[640px]:flex-col`}
            >
                {/* #9AA0A8 亮底对比度不足（≈2.9:1），收敛到 bodyText token（≈7:1，AA） */}
                <span className="text-[13.5px] text-[#5B6169]">© 2026 Code Scalpel</span>
                <span className="text-[13.5px] text-[#5B6169]">{copy.motto}</span>
            </div>
        </footer>
    )
}
