import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, FileJson, Table2 } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsGraphModel } from '../lib/cardsModel'
import type { CardsLocale } from '../lib/locales'
import { normalizeSourcePath } from '../lib/cardsViewUtils'

export function CardsExportMenu({
    model,
    locale,
    open: controlledOpen,
    onOpenChange,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    open?: boolean
    onOpenChange?: (open: boolean) => void
}) {
    const [internalOpen, setInternalOpen] = useState(false)
    const rootRef = useRef<HTMLDivElement | null>(null)
    const controlled = controlledOpen !== undefined
    const open = controlledOpen ?? internalOpen

    const updateOpen = useCallback((next: boolean | ((current: boolean) => boolean)) => {
        const value = typeof next === 'function' ? next(open) : next
        if (!controlled) setInternalOpen(value)
        onOpenChange?.(value)
    }, [controlled, onOpenChange, open])

    useEffect(() => {
        if (!open) return
        const onMouseDown = (event: MouseEvent) => {
            if (!rootRef.current?.contains(event.target as globalThis.Node)) updateOpen(false)
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') updateOpen(false)
        }
        document.addEventListener('mousedown', onMouseDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
            document.removeEventListener('mousedown', onMouseDown)
            document.removeEventListener('keydown', onKeyDown)
        }
    }, [open, updateOpen])

    const exportOverview = useCallback(() => {
        downloadText(
            'code-scalpel-cards-overview.json',
            'application/json;charset=utf-8',
            JSON.stringify(modelOverviewPayload(model), null, 2),
        )
        updateOpen(false)
    }, [model, updateOpen])

    const exportNodes = useCallback(() => {
        downloadText('code-scalpel-cards-nodes.csv', 'text/csv;charset=utf-8', modelNodesCsv(model))
        updateOpen(false)
    }, [model, updateOpen])

    const exportEdges = useCallback(() => {
        downloadText('code-scalpel-cards-edges.csv', 'text/csv;charset=utf-8', modelEdgesCsv(model))
        updateOpen(false)
    }, [model, updateOpen])

    return (
        <div className={styles.exportMenuRoot} ref={rootRef}>
            <button
                type="button"
                className={styles.headerButton}
                onClick={() => updateOpen((current) => !current)}
                aria-expanded={open}
                data-testid="ua-cards-export-button"
            >
                <Download />
                {locale.common.export}
            </button>
            {open && (
                <div className={styles.exportMenu} data-testid="ua-cards-export-menu">
                    <button type="button" className={styles.exportMenuItem} onClick={exportOverview} data-testid="ua-cards-export-overview-json">
                        <FileJson />
                        <span>
                            <strong>{locale.exportMenu.overviewJson}</strong>
                            <em>{locale.exportMenu.overviewDescription}</em>
                        </span>
                    </button>
                    <button type="button" className={styles.exportMenuItem} onClick={exportNodes} data-testid="ua-cards-export-nodes-csv">
                        <Table2 />
                        <span>
                            <strong>{locale.exportMenu.nodesCsv}</strong>
                            <em>{locale.exportMenu.nodesDescription}</em>
                        </span>
                    </button>
                    <button type="button" className={styles.exportMenuItem} onClick={exportEdges} data-testid="ua-cards-export-edges-csv">
                        <Table2 />
                        <span>
                            <strong>{locale.exportMenu.edgesCsv}</strong>
                            <em>{locale.exportMenu.edgesDescription}</em>
                        </span>
                    </button>
                </div>
            )}
        </div>
    )
}

function modelOverviewPayload(model: CardsGraphModel) {
    return {
        exportedAt: new Date().toISOString(),
        stats: model.stats,
        layers: model.layers.map((layer) => ({
            id: layer.id,
            nodeId: layer.nodeId,
            packages: layer.packageCount,
            files: layer.fileCount,
            symbols: layer.symbolCount,
        })),
        packages: model.packages.map((pkg) => ({
            id: pkg.id,
            nodeId: pkg.nodeId,
            title: pkg.title,
            files: pkg.files.length,
            symbols: pkg.files.reduce((sum, file) => sum + file.symbolCount, 0),
            islandCount: pkg.islandCount,
            spread: pkg.spread,
        })),
    }
}

function modelNodesCsv(model: CardsGraphModel): string {
    const packageIdByFile = new Map(model.files.map((file) => [file.id, file.packageId]))
    const rows: string[][] = [[
        'kind',
        'id',
        'nodeId',
        'label',
        'packageId',
        'fileId',
        'symbolKind',
        'loc',
        'degree',
    ]]
    for (const layer of model.layers) {
        rows.push(['layer', layer.id, layer.nodeId, layer.title, '', '', '', '', ''])
    }
    for (const pkg of model.packages) {
        rows.push(['package', pkg.id, pkg.nodeId, pkg.title, pkg.id, '', '', '', ''])
    }
    for (const file of model.files) {
        rows.push(['file', file.id, file.nodeId, file.name, file.packageId, file.id, '', String(file.loc), ''])
    }
    for (const symbol of model.symbols) {
        rows.push([
            'symbol',
            symbol.id,
            symbol.nodeId,
            symbol.name,
            packageIdByFile.get(symbol.fileId) ?? '',
            symbol.fileId,
            symbol.kind,
            String(symbol.loc),
            String(symbol.degree),
        ])
    }
    return rowsToCsv(rows)
}

function modelEdgesCsv(model: CardsGraphModel): string {
    const rows: string[][] = [[
        'id',
        'sourceNodeId',
        'targetNodeId',
        'sourceEntity',
        'targetEntity',
        'relType',
        'scope',
        'aggregated',
    ]]
    for (const relation of model.relations) {
        rows.push([
            relation.id,
            relation.sourceNodeId,
            relation.targetNodeId,
            relation.source,
            relation.target,
            relation.relType,
            relation.scope ?? '',
            relation.aggregated ? 'true' : 'false',
        ])
    }
    return rowsToCsv(rows)
}

function rowsToCsv(rows: string[][]): string {
    return rows.map((row) => row.map(csvEscape).join(',')).join('\n') + '\n'
}

function csvEscape(value: string): string {
    const normalized = normalizeSourcePath(value)
    if (/[",\n\r]/.test(normalized)) return `"${normalized.replace(/"/g, '""')}"`
    return normalized
}

function downloadText(filename: string, mimeType: string, text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: mimeType }))
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
