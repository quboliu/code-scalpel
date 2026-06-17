'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { Boxes, FileCode2, Layers3, Map, Maximize2, Search, ZoomIn, ZoomOut } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

import type { CardsFile, CardsGraphModel, CardsPackage } from '../lib/cardsModel'
import type { CardsProjection, ProjectedFile, ProjectedPackage } from '../lib/cardsProjection'

type CardsGraphViewProps = {
    projectId: string
    model: CardsGraphModel
    projection: CardsProjection
}

const MIN_ZOOM = 0.16
const MAX_ZOOM = 2.4
const READABLE_MIN_ZOOM = 0.28
const ZOOM_STEP = 1.22
const INITIAL_ZOOM = 0.86
const WHEEL_ZOOM_SENSITIVITY = 0.0012

type ViewportCamera = {
    zoom: number
    scrollLeft: number
    scrollTop: number
}

export function CardsGraphView({ projectId, model, projection }: CardsGraphViewProps) {
    const viewportRef = useRef<HTMLDivElement | null>(null)
    const sizerRef = useRef<HTMLDivElement | null>(null)
    const layerRef = useRef<HTMLDivElement | null>(null)
    const zoomBadgeRef = useRef<HTMLSpanElement | null>(null)
    const cameraRef = useRef<ViewportCamera>({ zoom: INITIAL_ZOOM, scrollLeft: 0, scrollTop: 0 })
    const zoomRef = useRef(INITIAL_ZOOM)
    const frameRef = useRef<number | null>(null)
    const panRef = useRef<{ pointerId: number; x: number; y: number; scrollLeft: number; scrollTop: number } | null>(null)
    const [query, setQuery] = useState('')
    const [selectedFileId, setSelectedFileId] = useState<string | null>(null)
    const [isPanning, setIsPanning] = useState(false)

    const normalizedQuery = query.trim().toLowerCase()

    const updateZoomBadge = useCallback((nextZoom: number) => {
        const badge = zoomBadgeRef.current
        if (badge) badge.textContent = `${Math.round(nextZoom * 100)}%`
    }, [])

    const applyCameraNow = useCallback(() => {
        const viewport = viewportRef.current
        const sizer = sizerRef.current
        const layer = layerRef.current
        if (!viewport || !sizer || !layer) return

        const camera = cameraRef.current
        const nextZoom = clamp(camera.zoom, MIN_ZOOM, MAX_ZOOM)
        const width = Math.ceil(projection.width * nextZoom)
        const height = Math.ceil(projection.height * nextZoom)
        const maxLeft = Math.max(0, width - viewport.clientWidth)
        const maxTop = Math.max(0, height - viewport.clientHeight)
        const nextLeft = clamp(camera.scrollLeft, 0, maxLeft)
        const nextTop = clamp(camera.scrollTop, 0, maxTop)

        camera.zoom = nextZoom
        camera.scrollLeft = nextLeft
        camera.scrollTop = nextTop
        zoomRef.current = nextZoom

        sizer.style.width = `${width}px`
        sizer.style.height = `${height}px`
        layer.style.transform = `translateZ(0) scale(${nextZoom})`
        viewport.scrollLeft = nextLeft
        viewport.scrollTop = nextTop
        updateZoomBadge(nextZoom)
    }, [projection.height, projection.width, updateZoomBadge])

    const scheduleCameraApply = useCallback(() => {
        if (frameRef.current != null) return
        frameRef.current = requestAnimationFrame(() => {
            frameRef.current = null
            applyCameraNow()
        })
    }, [applyCameraNow])

    const syncCameraFromDom = useCallback(() => {
        if (frameRef.current != null) return cameraRef.current
        const viewport = viewportRef.current
        if (!viewport) return cameraRef.current
        cameraRef.current = {
            zoom: zoomRef.current,
            scrollLeft: viewport.scrollLeft,
            scrollTop: viewport.scrollTop,
        }
        return cameraRef.current
    }, [])

    const setCamera = useCallback((nextZoom: number, scrollLeft: number, scrollTop: number, immediate = false) => {
        cameraRef.current.zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM)
        cameraRef.current.scrollLeft = scrollLeft
        cameraRef.current.scrollTop = scrollTop
        if (immediate) {
            if (frameRef.current != null) {
                cancelAnimationFrame(frameRef.current)
                frameRef.current = null
            }
            applyCameraNow()
        } else {
            scheduleCameraApply()
        }
    }, [applyCameraNow, scheduleCameraApply])

    const fitAllToViewport = useCallback(() => {
        const viewport = viewportRef.current
        if (!viewport || projection.width <= 0 || projection.height <= 0) return
        const next = Math.min(
            1.1,
            Math.max(MIN_ZOOM, Math.min((viewport.clientWidth - 40) / projection.width, (viewport.clientHeight - 40) / projection.height)),
        )
        setCamera(
            next,
            Math.max(0, (projection.width * next - viewport.clientWidth) / 2),
            Math.max(0, (projection.height * next - viewport.clientHeight) / 2),
            true,
        )
    }, [projection.height, projection.width, setCamera])

    const fitReadableToViewport = useCallback(() => {
        const viewport = viewportRef.current
        if (!viewport || projection.width <= 0 || projection.height <= 0) return
        const fitAll = Math.min((viewport.clientWidth - 40) / projection.width, (viewport.clientHeight - 40) / projection.height)
        const next = clamp(Math.max(READABLE_MIN_ZOOM, fitAll), MIN_ZOOM, 1.1)
        setCamera(
            next,
            Math.max(0, (projection.width * next - viewport.clientWidth) / 2),
            Math.max(0, (projection.height * next - viewport.clientHeight) / 2),
            true,
        )
    }, [projection.height, projection.width, setCamera])

    const zoomAtViewportPoint = useCallback((nextZoom: number, clientX: number, clientY: number) => {
        const viewport = viewportRef.current
        if (!viewport) return
        const camera = syncCameraFromDom()
        const rect = viewport.getBoundingClientRect()
        const anchorX = clientX - rect.left
        const anchorY = clientY - rect.top
        const currentZoom = camera.zoom || zoomRef.current
        const clampedZoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM)
        const worldX = (camera.scrollLeft + anchorX) / currentZoom
        const worldY = (camera.scrollTop + anchorY) / currentZoom
        setCamera(clampedZoom, worldX * clampedZoom - anchorX, worldY * clampedZoom - anchorY)
    }, [setCamera, syncCameraFromDom])

    const zoomAtViewportCenter = useCallback((nextZoom: number) => {
        const viewport = viewportRef.current
        if (!viewport) return
        const rect = viewport.getBoundingClientRect()
        zoomAtViewportPoint(nextZoom, rect.left + rect.width / 2, rect.top + rect.height / 2)
    }, [zoomAtViewportPoint])

    const handleWheel = useCallback((event: WheelEvent) => {
        if (event.ctrlKey || Math.abs(event.deltaY) >= Math.abs(event.deltaX)) {
            event.preventDefault()
            const viewport = viewportRef.current
            if (!viewport) return
            const camera = syncCameraFromDom()
            const rect = viewport.getBoundingClientRect()
            const anchorX = event.clientX - rect.left
            const anchorY = event.clientY - rect.top
            const currentZoom = camera.zoom || zoomRef.current
            const deltaY = normalizeWheelDeltaY(event, viewport)
            const nextZoom = clamp(currentZoom * Math.exp(-deltaY * WHEEL_ZOOM_SENSITIVITY), MIN_ZOOM, MAX_ZOOM)
            if (Math.abs(nextZoom - currentZoom) < 1e-6) return
            const worldX = (camera.scrollLeft + anchorX) / currentZoom
            const worldY = (camera.scrollTop + anchorY) / currentZoom
            setCamera(nextZoom, worldX * nextZoom - anchorX, worldY * nextZoom - anchorY)
        }
    }, [setCamera, syncCameraFromDom])

    const handlePointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return
        const target = event.target as HTMLElement
        if (target.closest('button,a,input')) return
        const viewport = viewportRef.current
        if (!viewport) return
        panRef.current = {
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            scrollLeft: viewport.scrollLeft,
            scrollTop: viewport.scrollTop,
        }
        viewport.setPointerCapture(event.pointerId)
        setIsPanning(true)
    }, [])

    const handlePointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
        const pan = panRef.current
        const viewport = viewportRef.current
        if (!pan || !viewport || pan.pointerId !== event.pointerId) return
        viewport.scrollLeft = pan.scrollLeft - (event.clientX - pan.x)
        viewport.scrollTop = pan.scrollTop - (event.clientY - pan.y)
        cameraRef.current.scrollLeft = viewport.scrollLeft
        cameraRef.current.scrollTop = viewport.scrollTop
    }, [])

    const finishPan = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
        const viewport = viewportRef.current
        if (panRef.current?.pointerId === event.pointerId && viewport?.hasPointerCapture(event.pointerId)) {
            viewport.releasePointerCapture(event.pointerId)
        }
        panRef.current = null
        setIsPanning(false)
    }, [])

    useLayoutEffect(() => {
        fitReadableToViewport()
    }, [fitReadableToViewport])

    useEffect(() => {
        const viewport = viewportRef.current
        if (!viewport) return
        viewport.addEventListener('wheel', handleWheel, { passive: false })
        return () => viewport.removeEventListener('wheel', handleWheel)
    }, [handleWheel])

    useEffect(() => {
        return () => {
            if (frameRef.current != null) cancelAnimationFrame(frameRef.current)
        }
    }, [])

    return (
        <TooltipProvider delayDuration={180}>
            <div data-testid="cards-graph-view" className="flex h-full min-h-0 flex-1 flex-col bg-[#f6f7f9] text-slate-950">
                <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-sm">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-cyan-50 text-cyan-700">
                            <Layers3 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h1 className="truncate text-sm font-semibold">Cards Graph</h1>
                                <Badge data-testid="cards-zoom-percent" variant="outline" className="hidden border-slate-300 text-slate-600 sm:inline-flex">
                                    <span ref={zoomBadgeRef}>{Math.round(zoomRef.current * 100)}%</span>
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
                        <IconButton label="Zoom out" onClick={() => zoomAtViewportCenter(Math.max(MIN_ZOOM, zoomRef.current / ZOOM_STEP))}>
                            <ZoomOut className="h-4 w-4" />
                        </IconButton>
                        <IconButton label="Zoom in" onClick={() => zoomAtViewportCenter(Math.min(MAX_ZOOM, zoomRef.current * ZOOM_STEP))}>
                            <ZoomIn className="h-4 w-4" />
                        </IconButton>
                        <IconButton label="Fit view" onClick={fitAllToViewport}>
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

                <div className="flex min-h-0 flex-1">
                    <main
                        ref={viewportRef}
                        data-testid="cards-viewport"
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={finishPan}
                        onPointerCancel={finishPan}
                        className={cn(
                            'min-w-0 flex-1 overflow-auto bg-[radial-gradient(circle_at_1px_1px,rgba(15,23,42,0.08)_1px,transparent_0)] [background-size:22px_22px]',
                            isPanning ? 'cursor-grabbing select-none' : 'cursor-grab',
                        )}
                    >
                        <div
                            ref={sizerRef}
                            className="relative"
                            style={{
                                width: Math.ceil(projection.width * zoomRef.current),
                                height: Math.ceil(projection.height * zoomRef.current),
                            }}
                        >
                            <div
                                ref={layerRef}
                                className="absolute left-0 top-0"
                                style={{
                                    width: projection.width,
                                    height: projection.height,
                                    transform: `translateZ(0) scale(${zoomRef.current})`,
                                    transformOrigin: 'top left',
                                    willChange: 'transform',
                                }}
                            >
                                {projection.packages.map((pkg) => (
                                    <PackageIslandView
                                        key={pkg.package.id}
                                        item={pkg}
                                        query={normalizedQuery}
                                    />
                                ))}
                                {projection.files.map((file) => (
                                    <FileCardView
                                        key={file.file.id}
                                        item={file}
                                        query={normalizedQuery}
                                        selected={file.file.id === selectedFileId}
                                        onSelect={() => setSelectedFileId((current) => current === file.file.id ? null : file.file.id)}
                                    />
                                ))}
                            </div>
                        </div>
                    </main>
                </div>
            </div>
        </TooltipProvider>
    )
}

function PackageIslandView({ item, query }: { item: ProjectedPackage; query: string }) {
    const pkg = item.package
    const matched = matchesPackage(pkg, query)
    return (
        <section
            data-testid="cards-package-island"
            className={cn(
                'pointer-events-none absolute rounded-lg border-2 shadow-[0_18px_42px_rgba(15,23,42,0.08)] transition-opacity',
                query && !matched && 'opacity-25',
            )}
            style={{
                left: item.x,
                top: item.y,
                width: item.width,
                height: item.height,
                borderColor: alpha(pkg.color, 0.5),
                background: `linear-gradient(180deg, ${alpha(pkg.color, 0.13)} 0 42px, ${alpha(pkg.color, 0.048)} 42px 100%)`,
            }}
        >
            <div className="absolute left-4 top-3 flex max-w-[calc(100%-32px)] items-center gap-2 rounded-md border border-white/80 bg-white/90 px-2.5 py-1.5 shadow-sm">
                <Boxes className="h-3.5 w-3.5 shrink-0" style={{ color: pkg.color }} />
                <div className="truncate text-xs font-semibold text-slate-800">{pkg.label}</div>
                <div className="shrink-0 text-[10px] text-slate-500">{pkg.fileCount} files</div>
                <div className="flex shrink-0 items-center gap-1">
                    {pkg.islandCount > 1 ? <Badge variant="warning" className="px-1.5 py-0 text-[10px]">{pkg.islandCount}i</Badge> : null}
                    {pkg.loose ? <Badge variant="outline" className="px-1.5 py-0 text-[10px]">loose</Badge> : null}
                </div>
            </div>
        </section>
    )
}

function FileCardView({ item, query, selected, onSelect }: { item: ProjectedFile; query: string; selected: boolean; onSelect: () => void }) {
    const file = item.file
    const matched = matchesFile(file, query)
    return (
        <button
            data-testid="cards-file-card"
            type="button"
            onClick={onSelect}
            className={cn(
                'absolute flex cursor-pointer flex-col rounded-md border bg-white px-3 py-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500',
                selected ? 'border-cyan-500 ring-2 ring-cyan-300' : 'border-slate-200',
                query && !matched && 'opacity-20',
            )}
            style={{
                left: item.x,
                top: item.y,
                width: item.width,
                height: item.height,
                borderTopColor: file.color,
                borderTopWidth: 4,
            }}
        >
            <div className="flex min-w-0 items-start gap-2">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md" style={{ backgroundColor: alpha(file.color, 0.13), color: file.color }}>
                    <FileCode2 className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-950">{file.name}</div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500">{file.packageLabel}</div>
                </div>
            </div>
            <div className="mt-3 min-h-[32px] overflow-hidden text-xs leading-4 text-slate-600 [display:-webkit-box] [-webkit-line-clamp:2] [-webkit-box-orient:vertical]">
                {file.dominantRelation
                    ? `${file.dominantRelation.type} is the dominant relationship in this file.`
                    : 'No relationship path has been observed for this file yet.'}
            </div>
            <div className="mt-auto flex items-center gap-1.5 overflow-hidden">
                <Badge variant="outline" className="border-slate-200 px-2">{file.symbolCount} sym</Badge>
                <Badge variant="success" className="px-2">{file.loc} LOC</Badge>
                <Badge variant="secondary" className="px-2">{file.relationCount} rel</Badge>
            </div>
        </button>
    )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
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

function matchesPackage(pkg: CardsPackage, query: string): boolean {
    if (!query) return true
    return pkg.label.toLowerCase().includes(query)
        || pkg.packageId.toLowerCase().includes(query)
        || pkg.files.some((file) => matchesFile(file, query))
}

function matchesFile(file: CardsFile, query: string): boolean {
    if (!query) return true
    return file.name.toLowerCase().includes(query)
        || file.id.toLowerCase().includes(query)
        || file.packageLabel.toLowerCase().includes(query)
}

function normalizeWheelDeltaY(event: WheelEvent, viewport: HTMLElement): number {
    if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * 16
    if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * viewport.clientHeight
    return event.deltaY
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value))
}

function alpha(color: string, opacity: number): string {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return `rgba(100, 116, 139, ${opacity})`
    const r = parseInt(color.slice(1, 3), 16)
    const g = parseInt(color.slice(3, 5), 16)
    const b = parseInt(color.slice(5, 7), 16)
    return `rgba(${r}, ${g}, ${b}, ${opacity})`
}
