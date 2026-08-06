import type { convertToExcalidrawElements } from '@excalidraw/excalidraw'

import { normalizeExcalidrawElements } from '@/lib/studio/excalidrawNormalize'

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

    // 坐标规范化（装载防线）：LLM 产物里绑定箭头缺 x/y 会让视口算出 NaN、
    // 整画布崩空白；normalize 就地修复可推导的、丢弃修不动的（顺带救活存量坏数据）。
    const rawElements = Array.isArray(data.elements) ? data.elements : []
    const normalized = normalizeExcalidrawElements(rawElements)
    if (normalized.repaired || normalized.dropped) {
      warn(
        `[ExcalidrawBoard] Scene normalized: repaired ${normalized.repaired}, dropped ${normalized.dropped} element(s) with invalid coordinates.`,
      )
    }
    try {
      const elements = convert(normalized.elements as Parameters<ConvertToExcalidrawElements>[0], {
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
  // 空白内容 = 明确的「空画布」指令，必须产出空场景去清画布。此前空串
  // JSON.parse 失败返回 undefined → 外部更新被调用方跳过 → 切到空文件时
  // 上一文件的场景残留画布，用户一动就被自动保存写进新文件（D-7 数据污染）。
  // 注意只对空白放行：非空但解析失败的内容仍返回 undefined（坏内容不清画布）。
  if (!value.trim()) {
    return { elements: [] as unknown as ExcalidrawRenderableScene['elements'], appState: {} }
  }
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
