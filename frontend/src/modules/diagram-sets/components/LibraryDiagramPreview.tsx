'use client'

import { useEffect, useState, type ComponentProps } from 'react'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'

export const nativePreviewLabels = { markmap: 'Markmap', excalidraw: 'Excalidraw', drawio: 'draw.io' }
type NativeEngine = keyof typeof nativePreviewLabels

export function isNativePreview(engine: string): engine is NativeEngine {
    return Object.prototype.hasOwnProperty.call(nativePreviewLabels, engine)
}

// The editor positions labels inside very large foreignObjects. Measure the visible shapes
// and text boxes in drawing coordinates so labels cannot inflate the preview's viewBox.
function snapshotDrawio(doc: Document): Blob | undefined {
    const svg = doc.querySelector<SVGSVGElement>('.geDiagramContainer svg')
    const pane = svg?.querySelector<SVGGElement>(':scope > g > g[transform]')
    const matrix = pane?.getScreenCTM()
    if (!svg || !pane || !matrix) return
    const inverse = matrix.inverse()
    const coordinates: DOMPoint[] = []
    const shapes = pane.querySelectorAll('path, rect, circle, ellipse, line, polygon, polyline, image, text, foreignObject div[style*="inline-block"]')
    for (const shape of shapes) {
        const box = shape.getBoundingClientRect()
        if (!box.width && !box.height) continue
        coordinates.push(new DOMPoint(box.left, box.top).matrixTransform(inverse),
            new DOMPoint(box.right, box.bottom).matrixTransform(inverse))
    }
    if (!coordinates.length) return
    const minX = Math.min(...coordinates.map(p => p.x)) - 12
    const minY = Math.min(...coordinates.map(p => p.y)) - 12
    const width = Math.max(...coordinates.map(p => p.x)) - minX + 12
    const height = Math.max(...coordinates.map(p => p.y)) - minY + 12
    const output = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
    output.setAttribute('viewBox', [minX, minY, width, height].join(' '))
    output.setAttribute('width', String(Math.ceil(width)))
    output.setAttribute('height', String(Math.ceil(height)))
    svg.querySelectorAll(':scope > defs').forEach(defs => output.appendChild(defs.cloneNode(true)))
    const drawing = pane.cloneNode(true) as SVGGElement
    drawing.removeAttribute('transform')
    output.appendChild(drawing)
    return new Blob([new XMLSerializer().serializeToString(output)], { type: 'image/svg+xml' })
}

function exportDrawio(xml: string, signal: AbortSignal): Promise<Blob> {
    return new Promise((resolve, reject) => {
        const frame = document.createElement('iframe')
        frame.setAttribute('aria-hidden', 'true')
        frame.tabIndex = -1
        frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:650px;border:0;'
        const abort = () => finish(new Error('Preview cancelled'))
        const timer = window.setTimeout(() => finish(new Error('draw.io preview timed out')), 45000)
        function finish(error?: Error, image?: Blob) {
            window.clearTimeout(timer)
            window.removeEventListener('message', receive)
            signal.removeEventListener('abort', abort)
            frame.remove()
            if (image) resolve(image)
            else reject(error)
        }
        function receive(event: MessageEvent) {
            if (event.origin !== window.location.origin || event.source !== frame.contentWindow) return
            let data
            try { data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data } catch { return }
            const send = (message: object) => frame.contentWindow?.postMessage(JSON.stringify(message), window.location.origin)
            if (data?.event === 'init') send({ action: 'load', xml, autosave: 0 })
            if (data?.event === 'load') {
                const capture = () => {
                    if (!frame.isConnected || signal.aborted) return
                    const image = frame.contentDocument && snapshotDrawio(frame.contentDocument)
                    if (image) finish(undefined, image)
                    else window.setTimeout(capture, 100)
                }
                window.requestAnimationFrame(capture)
            }
        }
        if (signal.aborted) return abort()
        window.addEventListener('message', receive)
        signal.addEventListener('abort', abort, { once: true })
        frame.src = '/draw/index.html?embed=1&proto=json&spin=0&libraries=0&noSaveBtn=1&lang=en'
        document.body.appendChild(frame)
    })
}

async function nativeImage(engine: NativeEngine, source: string, signal: AbortSignal) {
    if (engine === 'drawio') return exportDrawio(source, signal)
    const adapter = engine === 'markmap'
        ? (await import('@/components/draw/engines/markmap')).markmapAdapter
        : (await import('@/components/draw/engines/excalidraw')).excalidrawAdapter
    return adapter.export(source, 'svg')
}

function NativeImage({ engine, source, className }: { engine: NativeEngine; source: string; className?: string }) {
    const [image, setImage] = useState('')
    const [error, setError] = useState('')
    useEffect(() => {
        const controller = new AbortController()
        let objectUrl = ''
        setImage('')
        setError('')
        nativeImage(engine, source, controller.signal).then(blob => {
            if (!controller.signal.aborted) {
                objectUrl = URL.createObjectURL(blob)
                setImage(objectUrl)
            }
        }).catch(reason => {
            if (!controller.signal.aborted) setError(String(reason?.message || reason))
        })
        return () => {
            controller.abort()
            if (objectUrl) URL.revokeObjectURL(objectUrl)
        }
    }, [engine, source])
    return <div className={className} data-diagram-engine={engine} aria-busy={!image && !error}>
        {/* Native exports are ephemeral local Blob URLs. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image && <img src={image} alt={nativePreviewLabels[engine] + ' diagram'} className="mx-auto block h-full max-h-[650px] w-full object-contain" />}
        {error && <span role="alert">{error}</span>}
    </div>
}

type Props = Omit<ComponentProps<typeof GraphRenderer>, 'engine'> & { engine: string }

export function LibraryDiagramPreview({ engine, ...props }: Props) {
    if (isNativePreview(engine)) return <NativeImage engine={engine} source={props.source} className={props.className} />
    return <GraphRenderer {...props} engine={engine as GraphEngine} />
}
