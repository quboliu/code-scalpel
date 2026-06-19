'use client'

import { useEffect, useState, type ReactNode } from 'react'

import { fetchMapGeoJSON, MapNotReadyError, type MapGeoJSON } from '../map/_map/lib/geojsonApi'
import CardsGraphView from './components/CardsGraphView'
import type { CardsGraphIssue } from './lib/cardsModel'
import { buildUaCardsModel } from './lib/cardsModel'
import type { CardsKnowledgeGraph } from './lib/cardsKnowledgeGraph'
import type { CardsDomainGraph } from './lib/cardsDomainGraph'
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
    type CardsLocaleCode,
} from './lib/locales'

type Status = 'loading' | 'ready' | 'empty' | 'error'

interface Props {
    projectId: string
    viewSwitch?: ReactNode
}

export default function CardsGraphPage({ projectId, viewSwitch }: Props) {
    const [status, setStatus] = useState<Status>('loading')
    const [data, setData] = useState<MapGeoJSON | null>(null)
    const [model, setModel] = useState<Awaited<ReturnType<typeof buildUaCardsModel>> | null>(null)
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
        setData(null)
        setModel(null)
        setNativeKnowledgeGraph(null)
        setNativeDomainGraph(null)
        setKnowledgeSourceStatus('missing')
        setKnowledgeSourceIssues([])
        setDomainSourceStatus('missing')
        setDomainSourceIssues([])
        setErrMsg('')

        Promise.all([
            fetchMapGeoJSON(projectId, controller.signal),
            fetchOptionalCardsUaKnowledgeGraph(projectId, controller.signal),
            fetchOptionalCardsUaDomainGraph(projectId, controller.signal),
        ])
            .then(async ([geojson, knowledgeSource, domainSource]) => {
                if (!geojson.features || geojson.features.length === 0) {
                    setStatus('empty')
                    return
                }
                const nextModel = await buildUaCardsModel(geojson)
                if (controller.signal.aborted) return
                setData(geojson)
                setModel(nextModel)
                setNativeKnowledgeGraph(knowledgeSource.status === 'loaded' ? knowledgeSource.graph : null)
                setNativeDomainGraph(domainSource.status === 'loaded' ? domainSource.graph : null)
                setKnowledgeSourceStatus(knowledgeSource.status)
                setKnowledgeSourceIssues(cardsUaKnowledgeSourceDiagnosticsToIssues(knowledgeSource))
                setDomainSourceStatus(domainSource.status)
                setDomainSourceIssues(cardsUaDomainSourceDiagnosticsToIssues(domainSource))
                setStatus('ready')
            })
            .catch((err) => {
                if (controller.signal.aborted) return
                if (err instanceof MapNotReadyError) {
                    setStatus('empty')
                    return
                }
                setErrMsg(err instanceof Error ? err.message : String(err))
                setStatus('error')
            })

        return () => controller.abort()
    }, [projectId])

    if (status === 'loading') {
        return <CardsShellMessage title={locale.common.loading} viewSwitch={viewSwitch} />
    }
    if (status === 'empty') {
        return <CardsShellMessage title={locale.common.emptyTitle} body={locale.common.emptyBody} viewSwitch={viewSwitch} />
    }
    if (status === 'error') {
        return <CardsShellMessage title={locale.common.errorTitle} body={errMsg} danger viewSwitch={viewSwitch} />
    }
    if (!data || !model) return null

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

function CardsShellMessage({ title, body, danger, viewSwitch }: { title: string; body?: string; danger?: boolean; viewSwitch?: ReactNode }) {
    return (
        <div className="relative flex h-full min-h-0 flex-1 items-center justify-center bg-[#0a0a0a] text-[#f5f0eb]">
            {viewSwitch && <div className="absolute left-4 top-4 z-20">{viewSwitch}</div>}
            <div className="max-w-md rounded-lg border border-[rgba(212,165,116,0.14)] bg-[#111111] px-5 py-4 text-center shadow-2xl">
                <div className={danger ? 'text-sm font-semibold text-red-300' : 'text-sm font-semibold text-[#d4a574]'}>{title}</div>
                {body && <div className="mt-2 text-xs leading-5 text-[#a39787]">{body}</div>}
            </div>
        </div>
    )
}
