'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Layers3, Map, Maximize2, Search, ZoomIn, ZoomOut } from 'lucide-react'
import { Map as MapLibreMap, NavigationControl, type GeoJSONSource, type MapLayerMouseEvent } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type { CardsFile, CardsGraphModel } from '../lib/cardsModel'
import type { CardsProjection } from '../lib/cardsProjection'
import {
    buildCardsLayers,
    buildCardsMapFeatureCollection,
    cardsBaseStyle,
    cardsMapBounds,
    CARDS_FILE_FILL_LAYER_ID,
    CARDS_SOURCE_ID,
    type CardsMapFeatureCollection,
} from '../lib/cardsMapLibre'

type CardsMapLibreViewProps = {
    projectId: string
    model: CardsGraphModel
    projection: CardsProjection
}

const ZOOM_STEP = 1.22
const DEFAULT_CARDS_ZOOM_BOOST = 1.35

export function CardsMapLibreView({ projectId, model, projection }: CardsMapLibreViewProps) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const mapRef = useRef<MapLibreMap | null>(null)
    const baseZoomRef = useRef<number | null>(null)
    const fitBoundsRef = useRef<(() => void) | null>(null)
    const dataRef = useRef<CardsMapFeatureCollection | null>(null)
    const [query, setQuery] = useState('')
    const [selectedFileId, setSelectedFileId] = useState<string | null>(null)
    const [zoomPercent, setZoomPercent] = useState(100)
    const [ready, setReady] = useState(false)

    const selectedFile = useMemo(
        () => model.files.find((file) => file.id === selectedFileId) ?? null,
        [model.files, selectedFileId],
    )
    const data = useMemo(
        () => buildCardsMapFeatureCollection(model, projection, { query, selectedFileId }),
        [model, projection, query, selectedFileId],
    )
    dataRef.current = data

    const updateZoomPercent = useCallback((map: MapLibreMap) => {
        const baseZoom = baseZoomRef.current ?? map.getZoom()
        setZoomPercent(Math.round(100 * Math.pow(2, map.getZoom() - baseZoom)))
    }, [])

    useEffect(() => {
        const container = containerRef.current
        if (!container) return
        let disposed = false
        let resizeObserver: ResizeObserver | null = null

        const map = new MapLibreMap({
            container,
            style: cardsBaseStyle(),
            center: [0, 0],
            zoom: 1,
            minZoom: 0,
            maxZoom: 22,
            attributionControl: false,
            dragRotate: false,
            pitchWithRotate: false,
            renderWorldCopies: false,
        })
        mapRef.current = map
        if (typeof window !== 'undefined') {
            ;(window as unknown as { __cscardsmap?: MapLibreMap; __cscardsStats?: Record<string, number> }).__cscardsmap = map
        }
        map.addControl(new NavigationControl({ showCompass: false, visualizePitch: false }), 'bottom-left')

        map.on('load', () => {
            if (disposed) return
            const currentData = dataRef.current
            if (!currentData) return
            map.addSource(CARDS_SOURCE_ID, { type: 'geojson', data: currentData as GeoJSON.FeatureCollection })
            for (const layer of buildCardsLayers()) map.addLayer(layer)

            const bounds = cardsMapBounds(projection)
            const fit = () => {
                if (disposed) return
                map.resize()
                const cam = map.cameraForBounds(bounds, { padding: 44 })
                if (!cam) return
                const targetZoom = (cam.zoom ?? map.getZoom()) + DEFAULT_CARDS_ZOOM_BOOST
                map.easeTo({ ...cam, zoom: targetZoom, duration: 0 })
                baseZoomRef.current = targetZoom
                updateZoomPercent(map)
            }
            fitBoundsRef.current = fit

            const fitWhenSized = () => {
                map.resize()
                if (container.clientWidth <= 0 || container.clientHeight <= 0) return
                if (baseZoomRef.current == null) fit()
            }
            resizeObserver = new ResizeObserver(fitWhenSized)
            resizeObserver.observe(container)
            fitWhenSized()

            map.on('move', () => updateZoomPercent(map))
            map.on('click', handleMapClick)
            map.on('mouseenter', CARDS_FILE_FILL_LAYER_ID, () => {
                map.getCanvas().style.cursor = 'pointer'
            })
            map.on('mouseleave', CARDS_FILE_FILL_LAYER_ID, () => {
                map.getCanvas().style.cursor = ''
            })
            setReady(true)
            publishStats(dataRef.current ?? currentData)
        })

        map.on('error', (event) => {
            console.warn('[cards-maplibre] error', event?.error?.message ?? event)
        })

        function handleMapClick(event: MapLayerMouseEvent) {
            const features = map.queryRenderedFeatures(event.point, { layers: [CARDS_FILE_FILL_LAYER_ID] })
            const fileId = String(features[0]?.properties?.fileId ?? '')
            setSelectedFileId((current) => fileId ? (current === fileId ? null : fileId) : null)
        }

        return () => {
            disposed = true
            resizeObserver?.disconnect()
            resizeObserver = null
            map.remove()
            mapRef.current = null
            if (typeof window !== 'undefined') {
                const state = window as unknown as { __cscardsmap?: MapLibreMap; __cscardsStats?: Record<string, number> }
                if (state.__cscardsmap === map) delete state.__cscardsmap
                delete state.__cscardsStats
            }
        }
    }, [projection, updateZoomPercent])

    useEffect(() => {
        const source = mapRef.current?.getSource(CARDS_SOURCE_ID) as GeoJSONSource | undefined
        if (!source) return
        source.setData(data as GeoJSON.FeatureCollection)
        publishStats(data)
    }, [data])

    const zoomBy = useCallback((factor: number) => {
        const map = mapRef.current
        if (!map) return
        map.easeTo({ zoom: map.getZoom() + Math.log2(factor), duration: 180 })
    }, [])

    return (
        <TooltipProvider delayDuration={180}>
            <div data-testid="cards-graph-view" className="relative flex h-full min-h-0 flex-1 flex-col bg-[#f6f7f9] text-slate-950">
                <header className="z-10 flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-sm">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-cyan-50 text-cyan-700">
                            <Layers3 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h1 className="truncate text-sm font-semibold">Cards Graph</h1>
                                <Badge data-testid="cards-zoom-percent" variant="outline" className="hidden border-slate-300 text-slate-600 sm:inline-flex">
                                    {zoomPercent}%
                                </Badge>
                                <Badge variant="outline" className="hidden border-cyan-200 bg-cyan-50 text-cyan-700 md:inline-flex">
                                    MapLibre
                                </Badge>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                <span>{model.totals.packages} packages</span>
                                <span>{model.totals.files} files</span>
                                <span>{model.totals.symbols} symbols</span>
                                <span>{model.totals.relations} relations</span>
                                {model.layoutVersion ? <span className="truncate">layout {model.layoutVersion}</span> : null}
                            </div>
                        </div>
                    </div>

                    <div className="relative hidden w-[260px] md:block">
                        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                        <Input
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Filter packages or files"
                            className="h-9 rounded-md border-slate-200 bg-slate-50 pl-8 text-xs"
                        />
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                        <IconButton label="Zoom out" onClick={() => zoomBy(1 / ZOOM_STEP)}>
                            <ZoomOut className="h-4 w-4" />
                        </IconButton>
                        <IconButton label="Zoom in" onClick={() => zoomBy(ZOOM_STEP)}>
                            <ZoomIn className="h-4 w-4" />
                        </IconButton>
                        <IconButton label="Fit view" onClick={() => fitBoundsRef.current?.()}>
                            <Maximize2 className="h-4 w-4" />
                        </IconButton>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button asChild variant="outline" size="icon" className="h-9 w-9 rounded-md">
                                    <Link href={`/codesets/${projectId}/graph?view=map`} aria-label="Open map view">
                                        <Map className="h-4 w-4" />
                                    </Link>
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>Open map view</TooltipContent>
                        </Tooltip>
                    </div>
                </header>

                <main data-testid="cards-viewport" className="relative flex min-h-0 flex-1">
                    <div ref={containerRef} data-testid="cards-maplibre-canvas-host" className="min-h-0 w-full flex-1" />
                    {!ready && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#f6f7f9]/70">
                            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-cyan-600" />
                        </div>
                    )}
                    {selectedFile && <SelectedFileCard file={selectedFile} onClear={() => setSelectedFileId(null)} />}
                </main>
            </div>
        </TooltipProvider>
    )
}

function SelectedFileCard({ file, onClear }: { file: CardsFile; onClear: () => void }) {
    return (
        <div data-testid="cards-selected-file" className="absolute bottom-4 left-4 z-10 max-w-[360px] rounded-md border border-slate-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur">
            <div className="flex items-start gap-3">
                <div className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: file.color }} />
                <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-950">{file.name}</div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500">{file.packageLabel}</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge variant="outline" className="border-slate-200 px-2">{file.symbolCount} sym</Badge>
                        <Badge variant="success" className="px-2">{file.loc} LOC</Badge>
                        <Badge variant="secondary" className="px-2">{file.relationCount} rel</Badge>
                    </div>
                </div>
                <button type="button" onClick={onClear} className="rounded px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100">
                    Clear
                </button>
            </div>
        </div>
    )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant="outline" size="icon" className="h-9 w-9 rounded-md" onClick={onClick} aria-label={label}>
                    {children}
                </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    )
}

function publishStats(data: CardsMapFeatureCollection) {
    if (typeof window === 'undefined') return
    const counts = data.features.reduce<Record<string, number>>((acc, feature) => {
        const kind = feature.properties.kind
        acc[kind] = (acc[kind] ?? 0) + 1
        return acc
    }, {})
    ;(window as unknown as { __cscardsStats?: Record<string, number> }).__cscardsStats = counts
}
