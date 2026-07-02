'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import '@excalidraw/excalidraw/index.css'
import { captureLargestCanvas } from '@/lib/studio/annotatedImage'
import { createExcalidrawHitter, type ExcalidrawHitter } from '@/lib/studio/excalidrawHit'
import type { ContentCommitMeta } from '@/lib/studio/contentCommit'
import {
  parseExcalidrawScene,
  sceneForExcalidrawUpdate,
  shouldScrollToInitialExcalidrawContent,
} from './excalidrawScene'

/* The excalidraw visual board (Canvas visual family). Loaded client-only. Store-driven: the
   scene JSON is the file content — parsed into initialData, re-serialised on change
   (debounced). External updates use Excalidraw's imperative scene API so undo/viewport
   survive AI stream/final updates on the same file. */

type ExcalidrawModule = typeof import('@excalidraw/excalidraw')
type ConvertToExcalidrawElements = ExcalidrawModule['convertToExcalidrawElements']

let convertToRenderableExcalidrawElements: ConvertToExcalidrawElements | null = null

const Excalidraw = dynamic(
  () =>
    import('@excalidraw/excalidraw').then((m) => {
      convertToRenderableExcalidrawElements = m.convertToExcalidrawElements
      const LoadedExcalidraw = m.Excalidraw

      return function ExcalidrawWithConvertedInitialData({ initialValue, ...props }: any) {
        return (
          <LoadedExcalidraw
            {...props}
            initialData={parseExcalidrawScene(initialValue, convertToRenderableExcalidrawElements)}
          />
        )
      }
    }),
  {
    ssr: false,
    loading: () => <div className="flex h-full items-center justify-center text-sm text-gray-400">Loading board...</div>,
  },
) as ComponentType<any>

export default function ExcalidrawBoard({
  documentKey,
  value,
  commitMeta,
  readOnly,
  onChange,
  onExporterChange,
  onHitterChange,
}: {
  documentKey: string
  value: string
  commitMeta: ContentCommitMeta
  readOnly?: boolean
  onChange: (v: string) => void
  onExporterChange?: (exporter: (() => Promise<string | null>) | null) => void
  onHitterChange?: (hitter: ExcalidrawHitter | null) => void
}) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const apiRef = useRef<any>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const applyingExternal = useRef(true)
  const applyingExternalReleaseTimer = useRef<number | null>(null)
  const appliedElementCount = useRef(0)
  const [apiReady, setApiReady] = useState(false)

  const releaseApplyingExternalSoon = useCallback(() => {
    if (applyingExternalReleaseTimer.current) clearTimeout(applyingExternalReleaseTimer.current)
    applyingExternalReleaseTimer.current = window.setTimeout(() => {
      applyingExternal.current = false
      applyingExternalReleaseTimer.current = null
    }, 50)
  }, [])

  useEffect(() => {
    const api = apiRef.current
    if (!api || !apiReady || commitMeta.origin === 'user') return
    const scene = sceneForExcalidrawUpdate(
      value,
      commitMeta.origin !== 'external',
      convertToRenderableExcalidrawElements,
    )
    if (!scene) return

    applyingExternal.current = true
    const previousElementCount = appliedElementCount.current
    api.updateScene?.({ elements: scene.elements, appState: scene.appState })
    appliedElementCount.current = scene.elements.length
    if (shouldScrollToInitialExcalidrawContent(previousElementCount, scene.elements.length)) {
      api.scrollToContent?.(scene.elements, { fitToContent: true })
    }
    releaseApplyingExternalSoon()
  }, [apiReady, commitMeta.origin, commitMeta.revision, documentKey, releaseApplyingExternalSoon, value])

  const exportPng = useCallback(async () => {
    if (rootRef.current) {
      const visible = captureLargestCanvas(rootRef.current)
      if (visible) return visible
    }
    const api = apiRef.current
    if (!api) return null
    const { exportToCanvas } = await import('@excalidraw/excalidraw')
    const appState = api.getAppState?.() ?? {}
    const canvas = await exportToCanvas({
      elements: api.getSceneElements?.() ?? [],
      appState: {
        ...appState,
        exportBackground: true,
        viewBackgroundColor: appState.viewBackgroundColor ?? '#ffffff',
      },
      files: api.getFiles?.() ?? null,
      exportPadding: 16,
    })
    return canvas.toDataURL('image/png')
  }, [])

  useEffect(() => {
    onExporterChange?.(exportPng)
    return () => onExporterChange?.(null)
  }, [exportPng, onExporterChange])

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current)
      if (applyingExternalReleaseTimer.current) clearTimeout(applyingExternalReleaseTimer.current)
      applyingExternal.current = false
      onHitterChange?.(null)
    }
  }, [onHitterChange])

  return (
    <div ref={rootRef} className="h-full w-full">
      <Excalidraw
        initialValue={value}
        viewModeEnabled={readOnly}
        excalidrawAPI={(api: any) => {
          apiRef.current = api
          const elements = api?.getSceneElements?.()
          appliedElementCount.current = Array.isArray(elements) ? elements.length : 0
          setApiReady(!!api)
          if (api) {
            applyingExternal.current = true
            releaseApplyingExternalSoon()
          }
          onHitterChange?.(api ? createExcalidrawHitter(api) : null)
        }}
        onChange={(elements: unknown, appState: any) => {
          if (applyingExternal.current) return
          if (timer.current) clearTimeout(timer.current)
          timer.current = setTimeout(() => {
            const s = JSON.stringify({
              type: 'excalidraw',
              version: 2,
              source: 'studio',
              elements,
              appState: { viewBackgroundColor: appState?.viewBackgroundColor },
            })
            onChange(s)
          }, 1000)
        }}
      />
    </div>
  )
}
