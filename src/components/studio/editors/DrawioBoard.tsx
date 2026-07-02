'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import type { VisualBoardExport } from '@/lib/studio/annotatedImage'
import type { DrawioGraphHitter } from '@/lib/studio/drawioGraphHit'
import { createDrawioGraphHitter } from '@/lib/studio/drawioGraphHit'
import { EMPTY_DRAWIO_XML, drawioSourceIssue, isDrawioMxXml } from '@/lib/studio/drawioSource'
import type { ContentCommitMeta } from '@/lib/studio/contentCommit'
import {
  MERGE_SYNC_EXPORT_EVENT,
  drawioLoadPayload,
  isMergeSyncExportParentEvent,
  nextDrawioLoadAction,
  type DrawioLoadAction,
} from './drawioBoardProtocol'

/* The Draw.io visual board (Canvas visual family) talks to diagrams.net through the
   official embed JSON protocol directly. We intentionally do not use react-drawio here:
   its wrapper exports `data.data` through onSave and can race init/load, which is exactly
   how image data leaked into persisted drawio source. */

const VISION_EXPORT_EVENT = 'vision-export'
const HIT_TEST_EXPORT_EVENT = 'hit-test-export'
const DRAWIO_EMBED_URL = '/draw/index.html?embed=1&proto=json&spin=1&libraries=1'

type DrawioExportFormat = 'xml' | 'png' | 'svg'

type Rect = { x: number; y: number; width: number; height: number }

type DrawioViewState = {
  bounds?: Rect
  scale?: number
  translate?: { x: number; y: number }
  currentPage?: number
}

type DrawioExportAction = {
  format: DrawioExportFormat
  parentEvent?: string
  spin?: boolean
  scale?: number
  background?: string
  transparent?: boolean
  currentPage?: boolean
  border?: string
  shadow?: boolean
  grid?: boolean
  xml?: string
}

type PendingExport = {
  format: DrawioExportFormat
  parentEvent: string
  strictParentEvent?: boolean
  resolve: (value: any) => void
  reject: (reason: Error) => void
  timer: ReturnType<typeof setTimeout>
}

type ReadyWaiter = {
  requireExplicitLoad?: boolean
  resolve: () => void
  reject: (reason: Error) => void
  timer: ReturnType<typeof setTimeout>
}

function rectOf(value: unknown): Rect | undefined {
  if (!value || typeof value !== 'object') return undefined
  const r = value as Record<string, unknown>
  const x = Number(r.x)
  const y = Number(r.y)
  const width = Number(r.width)
  const height = Number(r.height)
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return undefined
  return { x, y, width, height }
}

function parentEventOf(value: any): string | undefined {
  if (typeof value?.parentEvent === 'string') return value.parentEvent
  return typeof value?.message?.parentEvent === 'string' ? value.message.parentEvent : undefined
}

function updateViewState(prev: DrawioViewState | null, data: any): DrawioViewState | null {
  const bounds = rectOf(data?.bounds)
  const scale = Number(data?.scale)
  const translate =
    data?.translate && Number.isFinite(Number(data.translate.x)) && Number.isFinite(Number(data.translate.y))
      ? { x: Number(data.translate.x), y: Number(data.translate.y) }
      : undefined
  const currentPage = Number(data?.currentPage)
  if (!bounds && !Number.isFinite(scale) && !translate && !Number.isFinite(currentPage)) return prev
  return {
    bounds: bounds ?? prev?.bounds,
    scale: Number.isFinite(scale) ? scale : prev?.scale,
    translate: translate ?? prev?.translate,
    currentPage: Number.isFinite(currentPage) ? currentPage : prev?.currentPage,
  }
}

function mxXmlFromExport(data: any): string | null {
  const candidates = [data?.xml, data?.data]
  const xml = candidates.find((v) => typeof v === 'string' && isDrawioMxXml(v))
  return typeof xml === 'string' ? xml : null
}

function pngDataFromExport(data: any): string | null {
  if (typeof data?.data !== 'string' || !data.data) return null
  if (data.data.startsWith('data:image/png') || /^[A-Za-z0-9+/=]+$/.test(data.data.slice(0, 128))) return data.data
  return null
}

function mapPointWithBounds(view: DrawioViewState | null, point: { x: number; y: number }, imageSize: { width: number; height: number }) {
  const b = view?.bounds
  if (!b || b.width <= 0 || b.height <= 0) return null
  return {
    x: ((point.x - b.x) / b.width) * imageSize.width,
    y: ((point.y - b.y) / b.height) * imageSize.height,
  }
}

export default function DrawioBoard({
  value,
  commitMeta,
  readOnly = true,
  onChange,
  onExporterChange,
  onGraphHitterChange,
}: {
  value: string
  commitMeta: ContentCommitMeta
  readOnly?: boolean
  onChange: (v: string) => void
  onExporterChange?: (exporter: (() => Promise<VisualBoardExport | null>) | null) => void
  onGraphHitterChange?: (hitter: DrawioGraphHitter | null) => void
}) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const pendingExport = useRef<PendingExport | null>(null)
  const exportQueue = useRef<Promise<void>>(Promise.resolve())
  const exportSeq = useRef(0)
  const readyWaiters = useRef<ReadyWaiter[]>([])
  const loadReady = useRef(false)
  const explicitLoadReady = useRef(false)
  const loadInFlight = useRef(false)
  const activeLoadAction = useRef<DrawioLoadAction | null>(null)
  const activeLoadXml = useRef<string | null>(null)
  const queuedLoadXml = useRef<string | null>(null)
  const initialized = useRef(false)
  const viewState = useRef<DrawioViewState | null>(null)
  const sourceIssueRef = useRef<string | null>(drawioSourceIssue(value))
  const loadXmlRef = useRef<string | undefined>(undefined)
  const currentXmlRef = useRef<string | undefined>(undefined)
  const confirmedXmlRef = useRef<string | null>(null)
  // Bumped every time the iframe's underlying document reloads (including the first load),
  // which discards whatever draw.io instance was there before — even if this React
  // component itself never remounts (e.g. an upstream/browser-triggered iframe reload).
  // Requests and their acks carry the epoch they belong to, so a stale ack arriving after
  // a reload can never be mistaken for confirming a request made to the fresh instance.
  const epochRef = useRef(0)
  const activeEpoch = useRef<number | null>(null)
  const [sourceIssue, setSourceIssue] = useState<string | null>(() => drawioSourceIssue(value))
  const [loadXml, setLoadXml] = useState<string | undefined>(() => {
    if (!value.trim()) return EMPTY_DRAWIO_XML
    return isDrawioMxXml(value) ? value : undefined
  })

  const iframeWindow = useCallback(() => {
    return iframeRef.current?.contentWindow ?? null
  }, [])

  const sendAction = useCallback(
    (action: Record<string, unknown>) => {
      iframeWindow()?.postMessage(JSON.stringify(action), '*')
    },
    [iframeWindow],
  )

  const startLoad = useCallback(
    (xml: string, options?: { forceLoad?: boolean }) => {
      // Compare against confirmedXmlRef (last content drawio actually acknowledged), not
      // currentXmlRef (set optimistically the instant we *send* a load/merge request). A
      // request can be sent and never acknowledged — e.g. drawio's own message listener
      // isn't registered yet — and trusting the optimistic value there would make a retry
      // think "same document already open" and wrongly choose merge against a drawio
      // instance that has no file open at all, which merge silently no-ops on forever.
      const action = nextDrawioLoadAction(confirmedXmlRef.current, xml, options?.forceLoad)
      currentXmlRef.current = xml
      loadReady.current = false
      explicitLoadReady.current = false
      loadInFlight.current = true
      activeLoadAction.current = action
      activeLoadXml.current = xml
      activeEpoch.current = epochRef.current
      sendAction(drawioLoadPayload(xml, action))
    },
    [sendAction],
  )

  const requestLoad = useCallback(
    (xml: string) => {
      if (loadInFlight.current) {
        queuedLoadXml.current = xml
        loadReady.current = false
        explicitLoadReady.current = false
        return
      }
      startLoad(xml)
    },
    [startLoad],
  )

  const emitXml = useCallback(
    (xml: string) => {
      if (!isDrawioMxXml(xml)) return false
      currentXmlRef.current = xml
      onChange(xml)
      return true
    },
    [onChange],
  )

  const rejectReadyWaiters = useCallback((error: Error) => {
    const waiters = readyWaiters.current
    readyWaiters.current = []
    waiters.forEach((w) => {
      clearTimeout(w.timer)
      w.reject(error)
    })
  }, [])

  useEffect(() => {
    const issue = drawioSourceIssue(value)
    sourceIssueRef.current = issue
    setSourceIssue(issue)
    if (issue) {
      loadReady.current = false
      explicitLoadReady.current = false
      loadInFlight.current = false
      activeLoadAction.current = null
      activeLoadXml.current = null
      queuedLoadXml.current = null
      setLoadXml(undefined)
      rejectReadyWaiters(new Error(issue))
      return
    }

    const nextXml = value.trim() ? value : EMPTY_DRAWIO_XML
    if (commitMeta.origin !== 'user' && isDrawioMxXml(nextXml)) {
      loadReady.current = false
      explicitLoadReady.current = false
      setLoadXml(nextXml)
    }
  }, [commitMeta.origin, rejectReadyWaiters, value])

  useEffect(() => {
    loadXmlRef.current = loadXml
  }, [loadXml])

  const resolveReady = useCallback((data: any, explicitLoad = false) => {
    viewState.current = updateViewState(viewState.current, data)
    loadReady.current = true
    if (explicitLoad) explicitLoadReady.current = true
    const remaining: ReadyWaiter[] = []
    const waiters = readyWaiters.current
    waiters.forEach((w) => {
      if (w.requireExplicitLoad && !explicitLoadReady.current) {
        remaining.push(w)
        return
      }
      clearTimeout(w.timer)
      w.resolve()
    })
    readyWaiters.current = remaining
  }, [])

  const finishLoad = useCallback(
    (data: any, explicitLoad = false) => {
      if (activeLoadXml.current) confirmedXmlRef.current = activeLoadXml.current
      if (queuedLoadXml.current) {
        const nextXml = queuedLoadXml.current
        queuedLoadXml.current = null
        startLoad(nextXml)
        return
      }
      loadInFlight.current = false
      activeLoadAction.current = null
      activeLoadXml.current = null
      activeEpoch.current = null
      resolveReady(data, explicitLoad)
    },
    [resolveReady, startLoad],
  )

  const fallbackMergeToLoad = useCallback(
    (error: unknown) => {
      const xml = activeLoadXml.current
      console.warn('Draw.io merge failed; falling back to load.', error)
      if (!xml || !isDrawioMxXml(xml)) {
        loadInFlight.current = false
        activeLoadAction.current = null
        activeLoadXml.current = null
        activeEpoch.current = null
        rejectReadyWaiters(new Error(`Draw.io merge failed: ${String(error)}`))
        return
      }
      startLoad(xml, { forceLoad: true })
    },
    [rejectReadyWaiters, startLoad],
  )

  // Shared by both watchdog timers: a load/merge that hasn't been acknowledged within the
  // grace period must NOT be assumed to have succeeded (that's exactly the bug this whole
  // mechanism exists to prevent) — retry with a definitive forced `load` instead. epochAt
  // guards against a timer scheduled before an iframe reload firing after — that reload's
  // own reset/watchdog already supersedes it.
  const handleLoadWatchdog = useCallback(
    (epochAt: number) => {
      if (epochRef.current !== epochAt) return
      if (loadReady.current) return
      if (loadInFlight.current) {
        const retryXml = queuedLoadXml.current ?? activeLoadXml.current
        queuedLoadXml.current = null
        if (retryXml) {
          startLoad(retryXml, { forceLoad: true })
          return
        }
      }
      if (iframeWindow()) resolveReady(null, false)
    },
    [iframeWindow, resolveReady, startLoad],
  )

  const requestMergeSyncExport = useCallback(() => {
    const target = iframeWindow()
    if (!target) return
    target.postMessage(
      JSON.stringify({
        action: 'export',
        format: 'xml',
        parentEvent: `${MERGE_SYNC_EXPORT_EVENT}-${++exportSeq.current}`,
      }),
      '*',
    )
  }, [iframeWindow])

  const handleIframeLoad = useCallback(() => {
    // The DOM `load` event fires for every reload of the underlying iframe document —
    // including upstream/browser-triggered reloads that don't remount this React component
    // (key stays the same). Whatever draw.io instance existed before is gone and has no
    // file open; bump the epoch and wipe all in-flight/confirmed bookkeeping so it can't be
    // mistaken for state belonging to the fresh instance.
    epochRef.current += 1
    const myEpoch = epochRef.current
    initialized.current = false
    loadReady.current = false
    explicitLoadReady.current = false
    loadInFlight.current = false
    activeLoadAction.current = null
    activeLoadXml.current = null
    activeEpoch.current = null
    queuedLoadXml.current = null
    confirmedXmlRef.current = null
    // Deliberately does NOT call requestLoad here: the DOM `load` event only means the
    // document/script finished parsing, not that draw.io's own app has registered its
    // postMessage listener yet. Racing a load/merge request ahead of that registration
    // means it's silently dropped — draw.io never opens a file, so a later `merge` retry
    // (which only patches an already-open file) no-ops forever. The `init` postMessage
    // draw.io sends once its app is truly ready is the only reliable trigger for that;
    // this timer is just a safety net in case that message never arrives.
    setTimeout(() => handleLoadWatchdog(myEpoch), 4500)
  }, [handleLoadWatchdog])

  const settleExport = useCallback((value: any, error?: Error) => {
    const pending = pendingExport.current
    if (!pending) return
    clearTimeout(pending.timer)
    pendingExport.current = null
    if (error) pending.reject(error)
    else pending.resolve(value)
  }, [])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      let data: any
      try {
        data = JSON.parse(event.data)
      } catch {
        return
      }
      if (!data || typeof data !== 'object') return

      if (data.event === 'init') {
        initialized.current = true
        const xml = loadXmlRef.current
        if (xml && !sourceIssueRef.current) requestLoad(xml)
        return
      }

      // A load/merge/autosave ack only confirms OUR active request if it's from the same
      // epoch we sent it in — otherwise it's a leftover from an iframe instance that has
      // since reloaded, and must not be mistaken for confirming a request against the
      // fresh (currently empty) instance.
      const isActiveRequest = loadInFlight.current && activeEpoch.current === epochRef.current

      if (data.event === 'merge') {
        if (data.error) {
          if (isActiveRequest && activeLoadAction.current === 'merge') {
            fallbackMergeToLoad(data.error)
          } else {
            console.warn('Draw.io merge reported an error after the merge request had settled.', data.error)
          }
          return
        }
        if (isActiveRequest && activeLoadAction.current === 'merge') {
          const hadQueuedLoad = !!queuedLoadXml.current
          finishLoad(data, true)
          if (!hadQueuedLoad) requestMergeSyncExport()
        }
        return
      }

      if (data.error) {
        if (isActiveRequest) {
          const action = activeLoadAction.current ?? 'load'
          const error = new Error(`Draw.io ${action} failed: ${String(data.error)}`)
          console.warn('Draw.io content load action failed.', data.error)
          loadInFlight.current = false
          activeLoadAction.current = null
          activeLoadXml.current = null
          activeEpoch.current = null
          rejectReadyWaiters(error)
          return
        }
        settleExport(null, new Error(`Draw.io export failed: ${String(data.error)}`))
        return
      }

      if (data.event === 'load') {
        if (isActiveRequest) finishLoad(data, true)
        return
      }

      if (data.event === 'autosave' || data.event === 'save') {
        viewState.current = updateViewState(viewState.current, data)
        if (isActiveRequest) {
          finishLoad(data, true)
          return
        }
        if (typeof data.xml === 'string') emitXml(data.xml)
        if (data.event === 'save') resolveReady(data, false)
        return
      }

      if (data.event === 'export') {
        const parentEvent = parentEventOf(data)
        viewState.current = updateViewState(viewState.current, data)
        if (parentEvent === 'save' || isMergeSyncExportParentEvent(parentEvent)) {
          const xml = mxXmlFromExport(data)
          if (xml) emitXml(xml)
        }
        const pending = pendingExport.current
        if (pending) {
          const matchedParent = parentEvent === pending.parentEvent
          const matchedFallback = !parentEvent && !pending.strictParentEvent && data?.format === pending.format
          if (matchedParent || matchedFallback) settleExport(data)
        }
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [emitXml, fallbackMergeToLoad, finishLoad, rejectReadyWaiters, requestLoad, requestMergeSyncExport, resolveReady, settleExport])

  useEffect(() => {
    if (!initialized.current || !loadXml || sourceIssue) return
    requestLoad(loadXml)
  }, [loadXml, requestLoad, sourceIssue])

  useEffect(() => {
    if (!loadXml || sourceIssue) return
    const epochAt = epochRef.current
    const timer = setTimeout(() => handleLoadWatchdog(epochAt), 4500)
    return () => clearTimeout(timer)
  }, [handleLoadWatchdog, loadXml, sourceIssue])

  const waitForReady = useCallback((options?: { requireExplicitLoad?: boolean }) => {
    const issue = sourceIssueRef.current
    if (issue) return Promise.reject(new Error(issue))
    const requireExplicitLoad = !!options?.requireExplicitLoad
    const ready = requireExplicitLoad ? explicitLoadReady.current : loadReady.current
    if (ready && iframeWindow()) return Promise.resolve()
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        readyWaiters.current = readyWaiters.current.filter((w) => w.timer !== timer)
        reject(new Error(requireExplicitLoad ? 'Draw.io is not fully loaded yet. Try again shortly.' : 'Draw.io is still loading, so the canvas image cannot be exported yet.'))
      }, 8000)
      readyWaiters.current.push({ requireExplicitLoad, resolve, reject, timer })
    })
  }, [iframeWindow])

  const requestExport = useCallback(
    async (format: DrawioExportFormat, parentEvent: string, extra?: Partial<DrawioExportAction>, options?: { strictParentEvent?: boolean }) => {
      const run = async () => {
        const target = iframeWindow()
        if (!target) throw new Error('Draw.io exporter is not ready yet.')
        if (pendingExport.current) throw new Error('Draw.io is already exporting. Please wait.')
        return new Promise<any>((resolve, reject) => {
          const timer = setTimeout(() => settleExport(null, new Error('Draw.io export timed out. Try again shortly.')), 10000)
          pendingExport.current = { format, parentEvent, strictParentEvent: options?.strictParentEvent, resolve, reject, timer }
          target.postMessage(JSON.stringify({ action: 'export', format, parentEvent, spin: format === 'png', ...extra }), '*')
        })
      }
      const queued = exportQueue.current.catch(() => undefined).then(run)
      exportQueue.current = queued.then(
        () => undefined,
        () => undefined,
      )
      return queued
    },
    [iframeWindow, settleExport],
  )

  const refreshViewStateForHit = useCallback(async () => {
    const xml = currentXmlRef.current || loadXmlRef.current
    if (!isDrawioMxXml(xml)) throw new Error('The current Draw.io source is not mxXML, so selections cannot be resolved.')
    await waitForReady()
    const data = await requestExport('xml', `${HIT_TEST_EXPORT_EVENT}-${++exportSeq.current}`, undefined, { strictParentEvent: true })
    viewState.current = updateViewState(viewState.current, data)
    const exportedXml = mxXmlFromExport(data)
    if (exportedXml) currentXmlRef.current = exportedXml
  }, [requestExport, waitForReady])

  // The hitter resolves against XML geometry + draw.io's reported view transform, never by
  // scanning iframe globals. Before every mark resolution it asks draw.io for a lightweight
  // XML export, which refreshes scale/translate after pure viewport operations such as zoom
  // and pan that do not trigger autosave.
  useEffect(() => {
    const iframe = iframeRef.current
    const overlay = rootRef.current
    if (!iframe || !overlay) {
      onGraphHitterChange?.(null)
      return undefined
    }
    onGraphHitterChange?.(
      createDrawioGraphHitter(() => currentXmlRef.current ?? '', () => viewState.current, iframe, overlay, refreshViewStateForHit),
    )
    return () => onGraphHitterChange?.(null)
  }, [onGraphHitterChange, refreshViewStateForHit])

  const exportPng = useCallback(async (): Promise<VisualBoardExport | null> => {
    const xml = currentXmlRef.current || loadXmlRef.current
    if (!isDrawioMxXml(xml)) throw new Error('The current Draw.io source is not mxXML, so the canvas image cannot be exported.')
    await waitForReady()
    const mappingView = viewState.current
    const png = await requestExport('png', `${VISION_EXPORT_EVENT}-${++exportSeq.current}`, {
      xml,
      scale: 1,
      transparent: false,
      background: '#ffffff',
      currentPage: true,
      border: '0',
      shadow: false,
      grid: false,
    })
    viewState.current = updateViewState(viewState.current, png)
    const dataUrl = pngDataFromExport(png)
    if (!dataUrl) throw new Error('Draw.io did not return a PNG image.')
    const canMapToExport = !!mappingView?.bounds
    return {
      dataUrl,
      ...(canMapToExport
        ? { mapContainerPointToImage: (point, imageSize) => mapPointWithBounds(mappingView, point, imageSize) }
        : {}),
    }
  }, [requestExport, waitForReady])

  useEffect(() => {
    onExporterChange?.(exportPng)
    return () => onExporterChange?.(null)
  }, [exportPng, onExporterChange])

  useEffect(() => {
    return () => {
      settleExport(null, new Error('Draw.io was unmounted; export was cancelled.'))
      rejectReadyWaiters(new Error('Draw.io was unmounted; export was cancelled.'))
      loadInFlight.current = false
      activeLoadAction.current = null
      activeLoadXml.current = null
      queuedLoadXml.current = null
    }
  }, [rejectReadyWaiters, settleExport])

  return (
    <div ref={rootRef} className="relative h-full w-full">
      <iframe
        ref={iframeRef}
        className={`diagrams-iframe absolute inset-0 h-full w-full min-w-[400px] border-0 ${readOnly ? 'pointer-events-none' : ''}`}
        src={DRAWIO_EMBED_URL}
        onLoad={handleIframeLoad}
        allow="clipboard-read; clipboard-write"
        title="Diagrams.net"
      />
      {sourceIssue && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/90 px-6 text-center text-sm text-gray-600 dark:bg-gray-950/90 dark:text-gray-300">
          <div className="max-w-md rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
            {sourceIssue}
            <div className="mt-1 text-xs opacity-80">Restore an &lt;mxfile&gt; or &lt;mxGraphModel&gt; document before editing or exporting.</div>
          </div>
        </div>
      )}
    </div>
  )
}
