import styles from '../../cards.module.css'
import type { CardsGraphModel } from '../../lib/cardsModel'
import type { CardsLocale } from '../../lib/locales'
import { normalizeSourcePath } from '../../lib/cardsViewUtils'
import { PanelTitle } from './CardsPanelPrimitives'

export function FilesPanel({ model, locale, onPick }: { model: CardsGraphModel; locale: CardsLocale; onPick: (nodeId: string) => void }) {
    return (
        <div className={styles.panelBody} data-testid="ua-cards-sidebar-files-panel">
            <PanelTitle eyebrow={locale.tabs.files} title={`${model.files.length} ${locale.common.files}`} />
            <div className={styles.list}>
                {model.files.map((file) => (
                    <button key={file.id} className={styles.listItem} onClick={() => onPick(file.nodeId)}>
                        <span className={styles.swatch} style={{ background: file.color }} />
                        <span className={styles.listMain}>{normalizeSourcePath(file.id)}</span>
                        <span className={styles.listMeta}>{file.symbolCount}</span>
                    </button>
                ))}
            </div>
        </div>
    )
}
