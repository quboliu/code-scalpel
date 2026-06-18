import type { CardsGraphModel, CardsLayer, CardsPackage } from './cardsModel'
import type { CardsLocale } from './locales'

export type CardsTourReference = {
    nodeId: string
    title: string
    subtitle: string
    kind: 'layer' | 'package'
}

export type CardsTourStep = {
    order: number
    title: string
    description: string
    languageLesson: string
    nodeIds: string[]
    references: CardsTourReference[]
    packageCount: number
    fileCount: number
    symbolCount: number
}

export function buildCardsTourSteps(model: CardsGraphModel, locale: CardsLocale): CardsTourStep[] {
    return model.layers.map((layer, index) => {
        const topPackages = topLayerPackages(layer, 3)
        return {
            order: index,
            title: layer.title,
            description: [
                layer.title,
                locale.learnPanel.layerDescriptionPrefix,
                `${layer.packageCount} ${locale.common.packages}${locale.common.listSeparator}`,
                `${layer.fileCount} ${locale.common.files}${locale.common.listSeparator}`,
                `${layer.symbolCount} ${locale.common.symbols}${locale.common.sentenceEnd}`,
                locale.learnPanel.layerDescriptionSuffix,
            ].join(' '),
            languageLesson: topPackages.length > 0
                ? `${locale.learnPanel.layerLessonPrefix} ${topPackages.map((pkg) => pkg.title).join(locale.common.listSeparator)}${locale.common.sentenceEnd}`
                : locale.learnPanel.layerLessonFallback,
            nodeIds: [layer.nodeId],
            references: [
                {
                    nodeId: layer.nodeId,
                    title: layer.title,
                    subtitle: `${layer.packageCount} ${locale.common.packages}`,
                    kind: 'layer',
                },
                ...topPackages.map((pkg) => ({
                    nodeId: pkg.nodeId,
                    title: pkg.title,
                    subtitle: `${pkg.fileCount} ${locale.common.files}`,
                    kind: 'package' as const,
                })),
            ],
            packageCount: layer.packageCount,
            fileCount: layer.fileCount,
            symbolCount: layer.symbolCount,
        }
    })
}

function topLayerPackages(layer: CardsLayer, limit: number): CardsPackage[] {
    return [...layer.packages]
        .sort((a, b) => packageScore(b) - packageScore(a) || a.title.localeCompare(b.title))
        .slice(0, limit)
}

function packageScore(pkg: CardsPackage): number {
    const symbolCount = pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)
    return symbolCount + pkg.fileCount * 5 + pkg.islandCount * 2
}
