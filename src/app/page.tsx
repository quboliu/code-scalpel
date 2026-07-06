'use client'

import { FONT_BODY, HomeStyles } from '@/components/home/shared'
import { HeroSection } from '@/components/home/HeroSection'
import { DualFormSection } from '@/components/home/DualFormSection'
import { WhoReadsSection } from '@/components/home/WhoReadsSection'
import { CapabilitiesSection } from '@/components/home/CapabilitiesSection'
import { DiagramsSection } from '@/components/home/DiagramsSection'
import { TackSection } from '@/components/home/TackSection'
import { PlatformOverview } from '@/components/home/PlatformOverview'
import { MissionSection } from '@/components/home/MissionSection'
import { FooterSection } from '@/components/home/FooterSection'

export default function Home() {
    return (
        <main
            className={`min-h-screen overflow-x-hidden bg-white text-[#16171A] leading-[1.6] antialiased selection:bg-[#FFD23F] selection:text-[#16171A] ${FONT_BODY}`}
        >
            <HomeStyles />
            <HeroSection />
            <DualFormSection />
            <WhoReadsSection />
            <CapabilitiesSection />
            <DiagramsSection />
            <TackSection />
            <PlatformOverview />
            <MissionSection />
            <FooterSection />
        </main>
    )
}
