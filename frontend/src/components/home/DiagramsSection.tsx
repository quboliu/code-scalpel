import { Network } from 'lucide-react'

import type { HomeLandingCopy } from '@/components/home/copy'
import { Blob, FONT_DISPLAY, IconBlock, ProductPreviewFrame } from '@/components/home/shared'

const DIAGRAM_ENGINES = ['Mermaid', 'PlantUML', 'D2', 'Graphviz', 'Markmap', 'Excalidraw', 'draw.io'] as const

export function DiagramsSection({ copy }: { copy: HomeLandingCopy['diagrams'] }) {
    return (
        <section id="diagrams" className="mt-24 border-y border-[#EDEFF2] bg-[#F7F8F9]">
            <div
                className="mx-auto grid max-w-[1240px] grid-cols-2 items-center gap-16 px-10 py-[84px]
                    max-[900px]:grid-cols-1 max-[900px]:px-6
                    max-[640px]:!px-[18px]"
            >
                <div className="relative">
                    <Blob
                        color="#8B5CF6"
                        style={{
                            left: '-4%',
                            top: '-8%',
                            width: '42%',
                            height: '56%',
                            borderRadius: '56% 44% 47% 53% / 50% 48% 52% 50%',
                            opacity: 0.7,
                        }}
                    />
                    <ProductPreviewFrame label="Diagram workspace preview" accent="#8B5CF6" />
                </div>
                <div>
                    <div className="mb-4 flex items-center gap-3">
                        <IconBlock color="#8B5CF6" Icon={Network} size={34} iconSize={17} />
                        <h2 className={`${FONT_DISPLAY} text-[32px] font-bold tracking-[-0.02em]`}>Diagrams</h2>
                    </div>
                    <p className="mb-[26px] text-[17.5px] leading-[1.62] text-[#5B6169]">{copy.description}</p>
                    <div className="flex flex-wrap gap-2.5">
                        {DIAGRAM_ENGINES.map((engine) => (
                            <span
                                key={engine}
                                className="rounded-[10px] border border-[#E7E9EC] bg-white px-4 py-[9px] text-[14.5px] font-semibold"
                            >
                                {engine}
                            </span>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    )
}
