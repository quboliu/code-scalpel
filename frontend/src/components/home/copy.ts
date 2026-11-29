export interface HomeIllustrationCopy {
    alt: string
    detail: string
    screenshotLabel: string
}

export type HomeLandingCopy = {
    hero: {
        navDocs: string
        navOpen: string
        badge: string
        titleA: string
        titleB: string
        sub1: string
        boldHuman: string
        sub2: string
        boldAgent: string
        sub3: string
        cta1: string
        cta2: string
    }
    dualForm: {
        eyebrow: string
        title1: string
        human: string
        mid: string
        machine: string
        end: string
        description: string
        humanLabel: string
        humanChips: readonly string[]
        machineLabel: string
        machineChips: readonly string[]
    }
    whoReads: {
        title: string
        subtitle: string
        keyCapabilities: string
        humanTitle: string
        humanDescription: string
        humanFeatures: readonly string[]
        agentDescription: string
        agentFeatures: readonly string[]
    }
    capabilities: {
        title: string
        subtitle: string
        sections: readonly {
            illustration: HomeIllustrationCopy
            kicker: string
            title: string
            description: string
            features: readonly string[]
        }[]
    }
    diagrams: {
        illustration: HomeIllustrationCopy
        description: string
    }
    tack: {
        illustration: HomeIllustrationCopy
        title: string
        description: string
        cards: readonly {
            title: string
            description: string
        }[]
    }
    platform: {
        title: string
        subtitle: string
        cards: {
            code: string
            articles: string
            diagrams: string
            tack: string
            monitor: string
            market: string
        }
    }
    mission: {
        eyebrow: string
        titleA: string
        titleB: string
        description: string
        cta1: string
        cta2: string
    }
    footer: {
        tagline: string
        productTitle: string
        humanTitle: string
        humanLinks: readonly string[]
        agentTitle: string
        agentLinks: readonly string[]
        motto: string
    }
}
