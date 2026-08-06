import { useCallback, useEffect, useRef, useState } from 'react'
import { useReactFlow } from '@xyflow/react'
import { Download, FileImage, FileJson, FileText, Table2 } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsFlowEdge, CardsFlowNode, CardsGraphModel } from '../lib/cardsModel'
import type { CardsDiffOverlay } from '../lib/cardsDiffOverlay'
import { buildCardsDiffAnalysisMarkdown } from '../lib/cardsDiffOverlay'
import type { CardsLocale } from '../lib/locales'
import {
    buildCardsActiveGraphExport,
    buildCardsActiveGraphSvg,
    buildCardsEdgesCsv,
    buildCardsNodesCsv,
    buildCardsOnboardingGuideMarkdown,
    buildCardsOverviewExport,
    downloadBlob,
    downloadText,
} from '../lib/cardsExportPayloads'
import type { CardsDomainGraph } from '../lib/cardsDomainGraph'
import type { CardsKnowledgeGraph } from '../lib/cardsKnowledgeGraph'
import type { CardsGraphViewMode } from '../lib/cardsViewTypes'

export function CardsExportMenu({
    model,
    locale,
    diffOverlay,
    graphViewMode = 'structural',
    knowledgeGraph,
    domainGraph,
    open: controlledOpen,
    onOpenChange,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    diffOverlay?: CardsDiffOverlay
    graphViewMode?: CardsGraphViewMode
    knowledgeGraph?: CardsKnowledgeGraph | null
    domainGraph?: CardsDomainGraph | null
    open?: boolean
    onOpenChange?: (open: boolean) => void
}) {
    const reactFlow = useReactFlow()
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
            JSON.stringify(buildCardsOverviewExport(model), null, 2),
        )
        updateOpen(false)
    }, [model, updateOpen])

    const exportOnboardingGuide = useCallback(() => {
        downloadText(
            'code-scalpel-cards-onboarding.md',
            'text/markdown;charset=utf-8',
            buildCardsOnboardingGuideMarkdown(model, locale, undefined, graphViewMode),
        )
        updateOpen(false)
    }, [graphViewMode, locale, model, updateOpen])

    const exportDiffAnalysis = useCallback(() => {
        if (!diffOverlay || diffOverlay.changedNodeIds.size === 0) return
        downloadText(
            'code-scalpel-cards-diff-analysis.md',
            'text/markdown;charset=utf-8',
            buildCardsDiffAnalysisMarkdown(model, diffOverlay, locale),
        )
        updateOpen(false)
    }, [diffOverlay, locale, model, updateOpen])

    const exportGraphJson = useCallback(() => {
        const structuralNodes = graphViewMode === 'structural' ? reactFlow.getNodes() as CardsFlowNode[] : []
        const structuralEdges = graphViewMode === 'structural' ? reactFlow.getEdges() as CardsFlowEdge[] : []
        const result = buildCardsActiveGraphExport({
            source: graphViewMode,
            model,
            structuralNodes,
            structuralEdges,
            viewport: graphViewMode === 'structural' ? reactFlow.getViewport() : { x: 0, y: 0, zoom: 1 },
            knowledgeGraph,
            domainGraph,
        })
        if (!result) {
            window.alert(locale.exportMenu.noGraphData)
            return
        }
        downloadText(
            result.filename,
            'application/json;charset=utf-8',
            JSON.stringify(result.payload, null, 2),
        )
        updateOpen(false)
    }, [domainGraph, graphViewMode, knowledgeGraph, locale.exportMenu.noGraphData, model, reactFlow, updateOpen])

    const exportGraphSvg = useCallback(() => {
        const result = buildCardsActiveGraphSvg({
            source: graphViewMode,
            structuralNodes: graphViewMode === 'structural' ? reactFlow.getNodes() as CardsFlowNode[] : [],
            structuralEdges: graphViewMode === 'structural' ? reactFlow.getEdges() as CardsFlowEdge[] : [],
            knowledgeGraph,
            domainGraph,
        })
        if (!result) {
            window.alert(locale.exportMenu.noGraphData)
            return
        }
        downloadText(result.filename, 'image/svg+xml;charset=utf-8', result.svgContent)
        updateOpen(false)
    }, [domainGraph, graphViewMode, knowledgeGraph, locale.exportMenu.noGraphData, reactFlow, updateOpen])

    const exportGraphPng = useCallback(async () => {
        const result = buildCardsActiveGraphSvg({
            source: graphViewMode,
            structuralNodes: graphViewMode === 'structural' ? reactFlow.getNodes() as CardsFlowNode[] : [],
            structuralEdges: graphViewMode === 'structural' ? reactFlow.getEdges() as CardsFlowEdge[] : [],
            knowledgeGraph,
            domainGraph,
        })
        if (!result) {
            window.alert(locale.exportMenu.noGraphData)
            return
        }
        try {
            const blob = await svgToPngBlob(result.svgContent, result.width, result.height)
            downloadBlob(blob, result.filename.replace(/\.svg$/, '.png'))
            updateOpen(false)
        } catch (error) {
            window.alert(`${locale.exportMenu.pngFailed}: ${error instanceof Error ? error.message : String(error)}`)
        }
    }, [domainGraph, graphViewMode, knowledgeGraph, locale.exportMenu.noGraphData, locale.exportMenu.pngFailed, reactFlow, updateOpen])

    const exportNodes = useCallback(() => {
        downloadText('code-scalpel-cards-nodes.csv', 'text/csv;charset=utf-8', buildCardsNodesCsv(model))
        updateOpen(false)
    }, [model, updateOpen])

    const exportEdges = useCallback(() => {
        downloadText('code-scalpel-cards-edges.csv', 'text/csv;charset=utf-8', buildCardsEdgesCsv(model))
        updateOpen(false)
    }, [model, updateOpen])

    const exportItems = [
        {
            id: 'graph-png',
            testId: 'ua-cards-export-graph-png',
            icon: <FileImage />,
            title: locale.exportMenu.graphPng,
            description: locale.exportMenu.graphPngDescription,
            onClick: exportGraphPng,
        },
        {
            id: 'graph-svg',
            testId: 'ua-cards-export-graph-svg',
            icon: <FileText />,
            title: locale.exportMenu.graphSvg,
            description: locale.exportMenu.graphSvgDescription,
            onClick: exportGraphSvg,
        },
        {
            id: 'graph-json',
            testId: 'ua-cards-export-graph-json',
            icon: <FileJson />,
            title: locale.exportMenu.graphJson,
            description: locale.exportMenu.graphJsonDescription,
            onClick: exportGraphJson,
        },
        {
            id: 'overview-json',
            testId: 'ua-cards-export-overview-json',
            icon: <FileJson />,
            title: locale.exportMenu.overviewJson,
            description: locale.exportMenu.overviewDescription,
            onClick: exportOverview,
        },
        {
            id: 'onboarding-md',
            testId: 'ua-cards-export-onboarding-md',
            icon: <FileText />,
            title: locale.exportMenu.onboardingMarkdown,
            description: locale.exportMenu.onboardingDescription,
            onClick: exportOnboardingGuide,
        },
        ...(diffOverlay && diffOverlay.changedNodeIds.size > 0 ? [{
            id: 'diff-md',
            testId: 'ua-cards-export-diff-md',
            icon: <FileText />,
            title: locale.exportMenu.diffMarkdown,
            description: locale.exportMenu.diffDescription,
            onClick: exportDiffAnalysis,
        }] : []),
        {
            id: 'nodes-csv',
            testId: 'ua-cards-export-nodes-csv',
            icon: <Table2 />,
            title: locale.exportMenu.nodesCsv,
            description: locale.exportMenu.nodesDescription,
            onClick: exportNodes,
        },
        {
            id: 'edges-csv',
            testId: 'ua-cards-export-edges-csv',
            icon: <Table2 />,
            title: locale.exportMenu.edgesCsv,
            description: locale.exportMenu.edgesDescription,
            onClick: exportEdges,
        },
    ]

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
                    {exportItems.map((item) => (
                        <button key={item.id} type="button" className={styles.exportMenuItem} onClick={item.onClick} data-testid={item.testId}>
                            {item.icon}
                            <span>
                                <strong>{item.title}</strong>
                                <em>{item.description}</em>
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

function svgToPngBlob(svgContent: string, width: number, height: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
        const svgUrl = URL.createObjectURL(new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' }))
        const image = new Image()
        image.onerror = () => {
            URL.revokeObjectURL(svgUrl)
            reject(new Error('could not render SVG as image'))
        }
        image.onload = () => {
            const scale = 2
            const canvas = document.createElement('canvas')
            canvas.width = Math.ceil(width * scale)
            canvas.height = Math.ceil(height * scale)
            const context = canvas.getContext('2d')
            if (!context) {
                URL.revokeObjectURL(svgUrl)
                reject(new Error('canvas context unavailable'))
                return
            }
            context.scale(scale, scale)
            context.drawImage(image, 0, 0, width, height)
            URL.revokeObjectURL(svgUrl)
            canvas.toBlob((blob) => {
                if (blob) resolve(blob)
                else reject(new Error('image encoding failed'))
            }, 'image/png')
        }
        image.src = svgUrl
    })
}
