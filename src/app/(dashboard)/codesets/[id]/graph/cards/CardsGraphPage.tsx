'use client'

import type { CSSProperties } from 'react'
import { useEffect, useState, type ReactNode } from 'react'

import { fetchMapGeoJSON, MapNotReadyError } from '../map/_map/lib/geojsonApi'
import styles from './cards.module.css'
import CardsGraphView from './components/CardsGraphView'
import { getCardsAccent, getCardsThemePreset } from './components/hooks/useCardsTheme'
import type { CardsGraphIssue, CardsGraphModel } from './lib/cardsModel'
import { buildUaCardsModel } from './lib/cardsModel'
import type { CardsKnowledgeGraph } from './lib/cardsKnowledgeGraph'
import type { CardsDomainGraph } from './lib/cardsDomainGraph'
import { buildCardsThemeVariables } from './lib/cardsThemeEngine'
import {
    cardsUaCodeSourceDiagnosticsToIssues,
    fetchOptionalCardsUaCodeGraph,
} from './lib/cardsUaCodeApi'
import {
    cardsUaDomainSourceDiagnosticsToIssues,
    fetchOptionalCardsUaDomainGraph,
    type CardsUaDomainSourceStatus,
} from './lib/cardsUaDomainApi'
import {
    cardsUaKnowledgeSourceDiagnosticsToIssues,
    fetchOptionalCardsUaKnowledgeGraph,
    type CardsUaKnowledgeSourceStatus,
} from './lib/cardsUaKnowledgeApi'
import {
    getCardsLocale,
    persistCardsLocaleCode,
    resolveCardsLocaleCode,
    type CardsLocale,
    type CardsLocaleCode,
} from './lib/locales'

type Status = 'loading' | 'ready' | 'empty' | 'error'

function cardsGraphModelHasContent(model: CardsGraphModel): boolean {
    return model.packages.length > 0 || model.files.length > 0 || model.symbols.length > 0
}

interface Props {
    projectId: string
    viewSwitch?: ReactNode
}

export default function CardsGraphPage({ projectId, viewSwitch }: Props) {
    const [status, setStatus] = useState<Status>('loading')
    const [model, setModel] = useState<CardsGraphModel | null>(null)
    const [nativeKnowledgeGraph, setNativeKnowledgeGraph] = useState<CardsKnowledgeGraph | null>(null)
    const [nativeDomainGraph, setNativeDomainGraph] = useState<CardsDomainGraph | null>(null)
    const [knowledgeSourceStatus, setKnowledgeSourceStatus] = useState<CardsUaKnowledgeSourceStatus>('missing')
    const [knowledgeSourceIssues, setKnowledgeSourceIssues] = useState<CardsGraphIssue[]>([])
    const [domainSourceStatus, setDomainSourceStatus] = useState<CardsUaDomainSourceStatus>('missing')
    const [domainSourceIssues, setDomainSourceIssues] = useState<CardsGraphIssue[]>([])
    const [errMsg, setErrMsg] = useState('')
    const [localeCode, setLocaleCode] = useState<CardsLocaleCode>(() => resolveCardsLocaleCode())
    const locale = getCardsLocale(localeCode)

    const changeLocale = (nextCode: CardsLocaleCode) => {
        setLocaleCode(nextCode)
        persistCardsLocaleCode(nextCode)
    }

    useEffect(() => {
        const controller = new AbortController()
        setStatus('loading')
        setModel(null)
        setNativeKnowledgeGraph(null)
        setNativeDomainGraph(null)
        setKnowledgeSourceStatus('missing')
        setKnowledgeSourceIssues([])
        setDomainSourceStatus('missing')
        setDomainSourceIssues([])
        setErrMsg('')

        // Native-first structural source: try the UA-shaped CodeGraph (derived
        // from Neo4j) before reaching for the Map GeoJSON product. Knowledge and
        // Domain stay independent optional native sources for their view modes.
        void (async () => {
            try {
                const [codeSource, knowledgeSource, domainSource] = await Promise.all([
                    fetchOptionalCardsUaCodeGraph(projectId, controller.signal),
                    fetchOptionalCardsUaKnowledgeGraph(projectId, controller.signal),
                    fetchOptionalCardsUaDomainGraph(projectId, controller.signal),
                ])
                if (controller.signal.aborted) return

                const codeIssues = cardsUaCodeSourceDiagnosticsToIssues(codeSource)
                const nativeModel = codeSource.status === 'loaded' ? codeSource.model : null
                let nextModel: CardsGraphModel | null =
                    nativeModel && cardsGraphModelHasContent(nativeModel) ? nativeModel : null

                if (!nextModel) {
                    // Fallback: the native source is missing/invalid/empty, so
                    // build the structural model from the Map GeoJSON product
                    // exactly as before. GeoJSON remains a fully supported path.
                    const geojson = await fetchMapGeoJSON(projectId, controller.signal)
                    if (controller.signal.aborted) return
                    if (!geojson.features || geojson.features.length === 0) {
                        setStatus('empty')
                        return
                    }
                    nextModel = await buildUaCardsModel(geojson)
                    if (controller.signal.aborted) return
                }

                const finalModel = codeIssues.length > 0
                    ? { ...nextModel, issues: [...nextModel.issues, ...codeIssues] }
                    : nextModel

                setModel(finalModel)
                setNativeKnowledgeGraph(knowledgeSource.status === 'loaded' ? knowledgeSource.graph : null)
                setNativeDomainGraph(domainSource.status === 'loaded' ? domainSource.graph : null)
                setKnowledgeSourceStatus(knowledgeSource.status)
                setKnowledgeSourceIssues(cardsUaKnowledgeSourceDiagnosticsToIssues(knowledgeSource))
                setDomainSourceStatus(domainSource.status)
                setDomainSourceIssues(cardsUaDomainSourceDiagnosticsToIssues(domainSource))
                setStatus('ready')
            } catch (err) {
                if (controller.signal.aborted) return
                if (err instanceof MapNotReadyError) {
                    setStatus('empty')
                    return
                }
                setErrMsg(err instanceof Error ? err.message : String(err))
                setStatus('error')
            }
        })()

        return () => controller.abort()
    }, [projectId])

    if (status === 'loading') {
        return <CardsShellMessage locale={locale} title={locale.common.loading} viewSwitch={viewSwitch} />
    }
    if (status === 'empty') {
        return <CardsShellMessage locale={locale} title={locale.common.emptyTitle} body={locale.common.emptyBody} viewSwitch={viewSwitch} />
    }
    if (status === 'error') {
        return <CardsShellMessage locale={locale} title={locale.common.errorTitle} body={errMsg} danger viewSwitch={viewSwitch} />
    }
    if (!model) return null

    return (
        <CardsGraphView
            projectId={projectId}
            model={model}
            locale={locale}
            localeCode={localeCode}
            nativeKnowledgeGraph={nativeKnowledgeGraph}
            nativeDomainGraph={nativeDomainGraph}
            knowledgeSourceStatus={knowledgeSourceStatus}
            knowledgeSourceIssues={knowledgeSourceIssues}
            domainSourceStatus={domainSourceStatus}
            domainSourceIssues={domainSourceIssues}
            onLocaleChange={changeLocale}
            viewSwitch={viewSwitch}
        />
    )
}

export function CardsShellMessage({
    locale,
    title,
    body,
    danger,
    viewSwitch,
}: {
    locale: CardsLocale
    title: string
    body?: string
    danger?: boolean
    viewSwitch?: ReactNode
}) {
    const preset = getCardsThemePreset('dark-gold')
    const accent = getCardsAccent(preset, preset.defaultAccentId)
    const themeStyle = buildCardsThemeVariables(preset, accent, 'serif') as CSSProperties
    const state = danger ? 'error' : body ? 'empty' : 'loading'

    return (
        <div
            className={`${styles.uaRoot} ${styles.noiseOverlay}`}
            data-theme={preset.mode}
            data-theme-preset={preset.id}
            data-heading-font="serif"
            data-testid="ua-cards-status-shell"
            style={themeStyle}
        >
            <header className={styles.statusHeader}>
                <div className={styles.statusBrandBlock}>
                    <span>{state === 'error' ? locale.common.statusUnavailable : locale.common.statusGraph}</span>
                    <strong>{locale.common.appName}</strong>
                </div>
                {viewSwitch && <div className={styles.viewSwitchSlot}>{viewSwitch}</div>}
            </header>
            <main className={styles.statusMain} data-state={state} data-testid="ua-cards-status-main">
                <div className={danger ? styles.statusPanelDanger : styles.statusPanel} data-testid="ua-cards-status-panel">
                    <span className={styles.statusEyebrow}>
                        {state === 'loading'
                            ? locale.common.statusGraph
                            : state === 'empty'
                                ? locale.common.statusWaiting
                                : locale.common.statusUnavailable}
                    </span>
                    <h1>{title}</h1>
                    {body && <p>{body}</p>}
                </div>
                <aside className={styles.statusAside} aria-hidden="true">
                    <span />
                    <span />
                    <span />
                </aside>
            </main>
            <footer className={styles.statusFooter}>{body ?? title}</footer>
        </div>
    )
}
