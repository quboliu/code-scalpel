import styles from '../cards.module.css'
import type { CardsLayer } from '../lib/cardsModel'
import type { CardsLocale } from '../lib/locales'

export function CardsLayerLegend({
    layers,
    activeLayer,
    locale,
}: {
    layers: CardsLayer[]
    activeLayer: CardsLayer | null
    locale: CardsLocale
}) {
    if (layers.length === 0) return null

    const orderedLayers = activeLayer
        ? [activeLayer, ...layers.filter((layer) => layer.id !== activeLayer.id)]
        : layers

    return (
        <section className={styles.layerLegend} data-testid="ua-cards-layer-legend">
            <div className={styles.layerLegendTitle}>
                {activeLayer ? activeLayer.title : locale.layerLegend.layerCount(layers.length)}
            </div>
            <div className={styles.layerLegendItems}>
                {orderedLayers.map((layer) => {
                    const active = activeLayer?.id === layer.id
                    const dimmed = !!activeLayer && !active
                    return (
                        <div
                            key={layer.id}
                            className={[
                                styles.layerLegendItem,
                                active ? styles.layerLegendItemActive : '',
                                dimmed ? styles.layerLegendItemDimmed : '',
                            ].filter(Boolean).join(' ')}
                            data-testid="ua-cards-layer-legend-item"
                        >
                            <span className={styles.layerLegendDot} style={{ backgroundColor: layer.color }} />
                            <strong title={layer.title}>{layer.title}</strong>
                            <em>{layer.fileCount} {locale.common.files}</em>
                        </div>
                    )
                })}
            </div>
        </section>
    )
}
