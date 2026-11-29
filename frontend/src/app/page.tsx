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
import type { HomeIllustrationCopy, HomeLandingCopy } from '@/components/home/copy'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

function stringList(value: unknown) {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

/**
 * 四个真实锚点（#capabilities/#diagrams/#tack/#platform）的键盘可达包装。
 * 锚点 id 保留在各 section 自身的 <section> 上（scroll 目标不变）；因本批次的
 * 写白名单不含其它 home section 文件，等价的可聚焦语义（tabIndex={-1}）落在
 * page 编排层的包装元素上：锚点跳转后键盘顺序焦点从该区块继续（浏览器对
 * 非聚焦锚点目标的 sequential focus navigation 行为），wrapper 自身也可被
 * 脚本聚焦。scroll 偏移由 HomeStyles 的 scroll-margin-top 负责。
 */
function AnchorFocusRegion({ children }: { children: ReactNode }) {
    return (
        <div tabIndex={-1} className="outline-none">
            {children}
        </div>
    )
}

export default async function Home() {
    const t = await getTranslations('home.landing')
    const screenshotLabel = t('viewScreenshot')
    const illustration = (alt: string, detail: string): HomeIllustrationCopy => ({ alt, detail, screenshotLabel })
    const copy: HomeLandingCopy = {
        hero: {
            navDocs: t('navDocs'),
            navOpen: t('navOpen'),
            badge: t('heroBadge'),
            titleA: t('heroTitleA'),
            titleB: t('heroTitleB'),
            sub1: t('heroSub1'),
            boldHuman: t('heroBoldHuman'),
            sub2: t('heroSub2'),
            boldAgent: t('heroBoldAgent'),
            sub3: t('heroSub3'),
            cta1: t('heroCta1'),
            cta2: t('heroCta2'),
        },
        dualForm: {
            eyebrow: t('dfEyebrow'),
            title1: t('dfTitle1'),
            human: t('dfHuman'),
            mid: t('dfMid'),
            machine: t('dfMachine'),
            end: t('dfEnd'),
            description: t('dfDesc'),
            humanLabel: t('dfHumanLabel'),
            humanChips: stringList(t.raw('humanChips.__items')),
            machineLabel: t('dfMachineLabel'),
            machineChips: stringList(t.raw('machineChips.__items')),
        },
        whoReads: {
            title: t('whoTitle'),
            subtitle: t('whoSub'),
            keyCapabilities: t('keyCaps'),
            humanTitle: t('humanTitle'),
            humanDescription: t('humanDesc'),
            humanFeatures: [t('humanF1'), t('humanF2'), t('humanF3')],
            agentDescription: t('agentDesc'),
            agentFeatures: [t('agentF1'), t('agentF2'), t('agentF3')],
        },
        capabilities: {
            title: t('capTitle'),
            subtitle: t('capSub'),
            sections: [
                {
                    kicker: t('cap1Kicker'),
                    illustration: illustration(t('cap1PreviewAlt'), 'ServeHTTP → handleHTTPRequest → Next'),
                    title: t('cap1Title'),
                    description: t('cap1Desc'),
                    features: [t('cap1F1'), t('cap1F2'), t('cap1F3')],
                },
                {
                    kicker: t('cap2Kicker'),
                    illustration: illustration(t('cap2PreviewAlt'), t('graphFigureDetail')),
                    title: t('cap2Title'),
                    description: t('cap2Desc'),
                    features: [t('cap2F1'), t('cap2F2'), t('cap2F3')],
                },
                {
                    kicker: t('cap3Kicker'),
                    illustration: illustration(t('cap3PreviewAlt'), t('studioFigureDetail')),
                    title: t('cap3Title'),
                    description: t('cap3Desc'),
                    features: [t('cap3F1'), t('cap3F2'), t('cap3F3')],
                },
            ],
        },
        diagrams: {
            description: t('diaDesc'),
            illustration: illustration(t('diagramPreviewAlt'), t('galleryFigureDetail')),
        },
        tack: {
            title: t('tackTitle'),
            illustration: illustration(t('skillPreviewAlt'), 'search_in_files → search_entities → get_source_code'),
            description: t('tackDesc'),
            cards: [
                { title: 'Skills', description: t('tackSkills') },
                { title: 'Tools', description: t('tackTools') },
                { title: 'Workflows', description: t('tackWorkflows') },
                { title: 'Memory', description: t('tackMemory') },
                { title: 'Hooks', description: t('tackHooks') },
                { title: 'LLM Config', description: t('tackLlm') },
            ],
        },
        platform: {
            title: t('platTitle'),
            subtitle: t('platSub'),
            cards: {
                code: t('platCode'),
                articles: t('platArticles'),
                diagrams: t('platDiagrams'),
                tack: t('platTack'),
                monitor: t('platMonitor'),
                market: t('platMarket'),
            },
        },
        mission: {
            eyebrow: t('closeEyebrow'),
            titleA: t('closeTitleA'),
            titleB: t('closeTitleB'),
            description: t('closeDesc'),
            cta1: t('closeCta1'),
            cta2: t('closeCta2'),
        },
        footer: {
            tagline: t('footTagline'),
            productTitle: t('footProduct'),
            humanTitle: t('footHuman'),
            humanLinks: [t('footHuman1'), t('footHuman2'), t('footHuman3')],
            agentTitle: t('footAgent'),
            agentLinks: [t('footAgent1'), t('footAgent2'), t('footAgent3')],
            motto: t('footMotto'),
        },
    }

    return (
        <main
            className={`min-h-screen overflow-x-hidden bg-white text-[#16171A] leading-[1.6] antialiased selection:bg-[#FFD23F] selection:text-[#16171A] ${FONT_BODY}`}
        >
            <HomeStyles />
            <HeroSection copy={copy.hero} />
            <DualFormSection copy={copy.dualForm} />
            <WhoReadsSection copy={copy.whoReads} />
            <AnchorFocusRegion>
                <CapabilitiesSection copy={copy.capabilities} />
            </AnchorFocusRegion>
            <AnchorFocusRegion>
                <DiagramsSection copy={copy.diagrams} />
            </AnchorFocusRegion>
            <AnchorFocusRegion>
                <TackSection copy={copy.tack} />
            </AnchorFocusRegion>
            <AnchorFocusRegion>
                <PlatformOverview copy={copy.platform} />
            </AnchorFocusRegion>
            <MissionSection copy={copy.mission} />
            <FooterSection copy={copy.footer} />
        </main>
    )
}
