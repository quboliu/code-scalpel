'use client'

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, RefreshCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'

import { fetchMapGeoJSON, MapGeoJSONRequestError, MapNotReadyError } from '../map/_map/lib/geojsonApi'
import { CardsMapLibreView } from './components/CardsMapLibreView'
import { buildCardsGraphModel } from './lib/cardsModel'
import { projectCardsGraph } from './lib/cardsProjection'

type CardsGraphPageProps = {
    projectId: string
}

export default function CardsGraphPage({ projectId }: CardsGraphPageProps) {
    const query = useQuery({
        queryKey: ['graph-map-geojson', projectId, 'cards'],
        queryFn: ({ signal }) => fetchMapGeoJSON(projectId, signal),
        staleTime: 60_000,
    })

    const model = useMemo(() => query.data ? buildCardsGraphModel(query.data) : null, [query.data])
    const projection = useMemo(() => model ? projectCardsGraph(model) : null, [model])

    if (query.isLoading) {
        return (
            <div className="flex h-full min-h-0 flex-1 items-center justify-center bg-[#f6f7f9]">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-cyan-600" />
            </div>
        )
    }

    if (query.error) {
        const notReady = query.error instanceof MapNotReadyError
        let message = 'Cards 视图加载失败。'
        if (notReady) {
            message = '地图布局尚未生成。Cards 视图需要复用地图 GeoJSON 事实源。'
        } else if (query.error instanceof MapGeoJSONRequestError && query.error.status === 400) {
            message = `${query.error.message}。请确认当前 URL 中的 codeset id 是有效项目 UUID。`
        } else if (query.error instanceof Error) {
            message = query.error.message
        }
        return (
            <div className="flex h-full min-h-0 flex-1 items-center justify-center bg-[#f6f7f9] px-6">
                <div className="max-w-md rounded-md border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                        {notReady ? 'Cards Graph is not ready' : 'Cards Graph cannot load'}
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
                    <Button variant="outline" size="sm" className="mt-4" onClick={() => query.refetch()}>
                        <RefreshCcw className="mr-2 h-4 w-4" />
                        Retry
                    </Button>
                </div>
            </div>
        )
    }

    if (!model || !projection || model.files.length === 0) {
        return (
            <div className="flex h-full min-h-0 flex-1 items-center justify-center bg-[#f6f7f9] px-6">
                <div className="max-w-sm rounded-md border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
                    当前地图事实源里没有可投影的文件卡片。
                </div>
            </div>
        )
    }

    return <CardsMapLibreView projectId={projectId} model={model} projection={projection} />
}
