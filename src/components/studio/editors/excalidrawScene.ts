import type { convertToExcalidrawElements } from '@excalidraw/excalidraw'

type ConvertToExcalidrawElements = typeof convertToExcalidrawElements

export type ExcalidrawRenderableScene = {
  elements: ReturnType<ConvertToExcalidrawElements>
  appState: Record<string, unknown>
}

type Warn = typeof console.warn

export function parseExcalidrawScene(
  value: string,
  convert: ConvertToExcalidrawElements | null,
  warn: Warn = console.warn,
): ExcalidrawRenderableScene | undefined {
  if (!convert) return undefined

  try {
    const data = JSON.parse(value)
    if (!data || typeof data !== 'object') return undefined

    const { collaborators, ...appState } = data.appState ?? {}
    void collaborators

    const sourceElements = Array.isArray(data.elements) ? data.elements : []
    try {
      const elements = convert(sourceElements as Parameters<ConvertToExcalidrawElements>[0], {
        regenerateIds: false,
      })
      return { elements, appState }
    } catch (error) {
      warn('[ExcalidrawBoard] Failed to convert Excalidraw skeleton scene.', error)
      return undefined
    }
  } catch {
    return undefined
  }
}

export function sceneForExcalidrawUpdate(
  value: string,
  preserveViewport: boolean,
  convert: ConvertToExcalidrawElements | null,
  warn: Warn = console.warn,
): ExcalidrawRenderableScene | undefined {
  const scene = parseExcalidrawScene(value, convert, warn)
  if (!scene || !preserveViewport) return scene

  const { scrollX, scrollY, zoom, width, height, offsetTop, offsetLeft, ...appState } =
    scene.appState
  void scrollX
  void scrollY
  void zoom
  void width
  void height
  void offsetTop
  void offsetLeft

  return { elements: scene.elements, appState }
}

export function shouldScrollToInitialExcalidrawContent(
  previousElementCount: number,
  nextElementCount: number,
): boolean {
  return previousElementCount === 0 && nextElementCount > 0
}
