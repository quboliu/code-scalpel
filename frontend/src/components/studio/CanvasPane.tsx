'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { EditorView } from '@codemirror/view'
import { ChevronsLeft, ChevronsRight, ListTree } from 'lucide-react'

import MarkdownEditor from './editors/MarkdownEditor'
import { FileTypeIcon } from './FileTypeIcon'
import { MarkdownOutline } from './MarkdownOutline'
import { MarkdownStyleMenu } from './MarkdownStyleMenu'
import { extractMarkdownHeadings } from '@/lib/studio/markdownHeadings'
import {
  MARKDOWN_OUTLINE_SCROLL_OFFSET,
  findActiveMarkdownHeading,
  findMarkdownHeadingElement,
  scrollMarkdownHeadingIntoContainer,
} from '@/lib/studio/markdownScrollSync'
import {
  readReaderPreferences,
  writeReaderPreferences,
  type StudioReaderPreferences,
} from '@/lib/studio/readerPreferences'
import MermaidPreview from './editors/MermaidPreview'
import ServerRenderPreview from './editors/ServerRenderPreview'
import GraphvizPreview from './editors/GraphvizPreview'
import MarkmapPreview from './editors/MarkmapPreview'
import ExcalidrawBoard from './editors/ExcalidrawBoard'
import DrawioBoard from './editors/DrawioBoard'
import AnnotationOverlay from './AnnotationOverlay'
import SelectionToChat from './SelectionToChat'
import { lineRangeOfSlice, type SourceSelectionPayload, type SourceSelectionProvider } from '@/lib/studio/sourceSelection'
import type { AnnotationMark, AnnotationTool, CanvasAnnotation } from '@/lib/studio/annotations'
import { type StudioNode, type FileType, fileTypeOf, familyOf, MODES, ENGINE_LABEL, ENGINE_COLOR } from '@/lib/studio/store'
import { useI18n } from '@/lib/i18n'
import { CsvEditor } from '@/app/(dashboard)/codesets/[id]/space/_components/editors/CsvEditor'
import { ImageViewer } from '@/app/(dashboard)/codesets/[id]/space/_components/editors/ImageViewer'
import { composeAnnotatedPng, type VisualBoardExport, type VisualImageExporter } from '@/lib/studio/annotatedImage'
import type { DrawioGraphHitter } from '@/lib/studio/drawioGraphHit'
import type { ExcalidrawHitter } from '@/lib/studio/excalidrawHit'
import type { ContentCommitMeta, SaveState } from '@/lib/studio/contentCommit'
import { ParadigmSoulStrip } from '@/components/paradigms/ParadigmSoulStrip'

/* Center pane: the type-aware Canvas. Mounts an editor by the opened file's family
   (markdown 源码/Live/阅读 · DSL 源码/预览 · visual 编辑/预览), carries the shared annotation
   overlay (光标/框选/画笔/评论). Content is controlled by StudioShell (single source of truth
   so the AI Capture bundle sees live source). */

const TOOLS: { id: AnnotationTool; label: string; zh: string }[] = [
  { id: 'cursor', label: 'Cursor', zh: '指针' },
  { id: 'marquee', label: 'Marquee', zh: '框选' },
  { id: 'pen', label: 'Pen', zh: '画笔' },
  { id: 'comment', label: 'Comment', zh: '评论' },
]

/* Shared id prefix so the outline (extractMarkdownHeadings on the source) and the reading
   view (MarkdownView's h1..h6 ids) agree on the same anchor ids. */
const HEADING_PREFIX = 'studio-md-'

function bboxOf(mark: AnnotationMark): { x: number; y: number; w: number; h: number } {
  if (mark.kind === 'marquee') return { x: mark.x, y: mark.y, w: mark.w, h: mark.h }
  if (mark.kind === 'point') return { x: mark.x, y: mark.y, w: 0, h: 0 }
  const xs = mark.points.map((p) => p.x)
  const ys = mark.points.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

function markViewportRect(mark: AnnotationMark, overlay: HTMLElement): { left: number; top: number; right: number; bottom: number } {
  const root = overlay.getBoundingClientRect()
  const bb = bboxOf(mark)
  return {
    left: root.left + bb.x,
    top: root.top + bb.y,
    right: root.left + bb.x + bb.w,
    bottom: root.top + bb.y + bb.h,
  }
}

/* task 202607050629：codeset space 专属 file_kind（csv/image/svg/unknown）不走
   引擎家族分发，挂专用查看/编辑器；readOnly 模式（Space 页）只留阅读/预览。 */
const SPACE_KIND_LABEL: Record<string, string> = { csv: 'CSV', image: 'Image', svg: 'SVG', unknown: 'File' }
const SPACE_KIND_COLOR: Record<string, string> = { csv: '#0d9488', image: '#db2777', svg: '#db2777', unknown: '#6b7280' }
const CSV_MODES = [
  { id: 'grid', label: 'Grid', zh: '表格' },
  { id: 'text', label: 'Text', zh: '文本' },
]

export default function CanvasPane({
  node,
  recentFiles = [],
  onOpenFile,
  canUploadFiles = true,
  value,
  commitMeta,
  onChange,
  annotations,
  onCommitAnnotation,
  annotationsProcessing = false,
  saveState,
  onSaveNow,
  onReloadContent,
  onVisualExporterChange,
  readOnly = false,
  onRequestEdit,
  onAddSelectionReference,
  onSelectionProviderChange,
  onCreateDraft,
}: {
  node: StudioNode | null
  canUploadFiles?: boolean
  recentFiles?: StudioNode[]
  onOpenFile?: (id: string) => void
  value: string
  commitMeta: ContentCommitMeta
  onChange: (v: string) => void
  annotations: CanvasAnnotation[]
  onCommitAnnotation: (a: CanvasAnnotation) => void
  annotationsProcessing?: boolean
  saveState: SaveState
  onSaveNow: () => void
  /** 内容加载失败时重新拉取（评审 D6 的错误态恢复路径）。 */
  onReloadContent: () => void
  onVisualExporterChange?: (exporter: VisualImageExporter | null) => void
  readOnly?: boolean
  onRequestEdit?: () => void
  /** 选区「加入对话」（未传即禁用浮动 pill——如 AI 面板隐藏时）。 */
  onAddSelectionReference?: (sel: SourceSelectionPayload) => void
  /** 把「当前活动选区」探针注册给壳层（⌘L 有选区加选区、无选区加整文件）。 */
  onSelectionProviderChange?: (provider: SourceSelectionProvider | null) => void
  /** 空画布 CTA 直接新建草稿（复用 FileTree「+ New」同一条链路）；只读态不传。 */
  onCreateDraft?: (parentId: string | null, type: FileType) => unknown
}) {
  const { locale, t: i18nT } = useI18n()
  const zh = locale === 'zh'
  const [mode, setMode] = useState('source')
  const [tool, setTool] = useState<AnnotationTool>('cursor')

  const spaceKind = node?.spaceFileKind && SPACE_KIND_LABEL[node.spaceFileKind] ? node.spaceFileKind : null
  const t = node && !spaceKind ? fileTypeOf(node) : null
  const family = t ? familyOf(t) : 'markdown'

  // readOnly 下各家族只留纯查看模式。
  const modeOptions = useMemo(() => {
    if (spaceKind === 'csv') return CSV_MODES
    if (spaceKind) return []
    if (!t) return []
    if (!readOnly) return MODES[family]
    if (family === 'markdown') return MODES.markdown.filter((m) => m.id === 'reading')
    return MODES[family].filter((m) => m.id === 'preview')
  }, [spaceKind, t, family, readOnly])

  // —— 模式 tab 完整语义（T5-C #13）：单文件模型不变，模式切换补 tablist/tab/tabpanel
  // 与方向键（←/→ 循环、Home/End 跳首尾）。只有一种模式时不造假 tab。
  // id 用 useId 实例前缀：组件多实例共存时 tab/panel 的 aria linkage 仍各自闭合。
  const uid = useId()
  const hasModeTabs = modeOptions.length > 1
  const modeTabId = (id: string) => `${uid}-mode-tab-${id}`
  const MODE_PANEL_ID = `${uid}-tabpanel`

  function onModeTabsKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!hasModeTabs) return
    const index = modeOptions.findIndex((m) => m.id === mode)
    let next = -1
    if (event.key === 'ArrowRight') next = (index + 1) % modeOptions.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + modeOptions.length) % modeOptions.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = modeOptions.length - 1
    else return
    event.preventDefault()
    const target = modeOptions[next]
    setMode(target.id)
    document.getElementById(modeTabId(target.id))?.focus()
  }

  // Resolve a geometric mark → the text/labels under it (the no-vision floor).
  const mdViewRef = useRef<EditorView | null>(null)
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const dslTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const boardExporterRef = useRef<(() => Promise<VisualBoardExport | null>) | null>(null)
  const drawioGraphHitterRef = useRef<DrawioGraphHitter | null>(null)
  const excalidrawHitterRef = useRef<ExcalidrawHitter | null>(null)
  const setBoardExporter = useCallback((exporter: (() => Promise<VisualBoardExport | null>) | null) => {
    boardExporterRef.current = exporter
  }, [])
  const setDrawioGraphHitter = useCallback((hitter: DrawioGraphHitter | null) => {
    drawioGraphHitterRef.current = hitter
  }, [])
  const setExcalidrawHitter = useCallback((hitter: ExcalidrawHitter | null) => {
    excalidrawHitterRef.current = hitter
  }, [])
  async function resolveSelection(
    mark: AnnotationMark,
    overlay: HTMLElement,
  ): Promise<{ selectedText?: string; targets?: CanvasAnnotation['targets'] } | undefined> {
    const rect = markViewportRect(mark, overlay)
    // markdown: the source text under the mark (CM6 coordinate mapping).
    const v = mdViewRef.current
    if (family === 'markdown' && v) {
      const from = v.posAtCoords({ x: rect.left, y: rect.top })
      const to = v.posAtCoords({ x: rect.right, y: rect.bottom })
      if (from != null && to != null) {
        const text = v.state.doc.sliceString(Math.min(from, to), Math.max(from, to)).trim()
        if (text) return { selectedText: text.slice(0, 2000) }
      }
    }
    // drawio: resolved from the source XML's own geometry + draw.io's reported view transform
    // (drawioGraphHit.ts) — draw.io's embed iframe never exposes a live graph instance to
    // reach into, so this is the sole hit-testing path (available as soon as the board mounts,
    // not just a best-effort fallback).
    if (family === 'visual' && t === 'drawio' && bodyRef.current) {
      const hitter = drawioGraphHitterRef.current
      return { targets: hitter ? await hitter(mark) : [] }
    }
    if (family === 'visual' && t === 'excalidraw') {
      const hitter = excalidrawHitterRef.current
      return { targets: hitter ? hitter(mark) : [] }
    }
    // DSL diagrams: the labels of the rendered SVG <text> nodes the mark covers (no source
    // map needed — works for mermaid / d2 / graphviz / plantuml previews).
    if (family === 'dsl' && bodyRef.current) {
      const hit = Array.from(bodyRef.current.querySelectorAll('svg text'))
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return r.right >= rect.left && r.left <= rect.right && r.bottom >= rect.top && r.top <= rect.bottom
        })
        .map((el) => (el.textContent || '').trim())
        .filter(Boolean)
      if (hit.length) return { selectedText: hit.join(' / ').slice(0, 2000) }
    }
    return undefined
  }

  // 当前活动选区（add to chat 的内容真值）。CM6 取 state 而非 DOM 选区——Live
  // 模式下 DOM 里是渲染文本（**bold** 丢星号），state 才是选中的「源码文本」。
  const resolveSourceSelection = useCallback((): SourceSelectionPayload | null => {
    // markdown 源码 / Live：同一 CM6 实例。
    const view = mdViewRef.current
    if (family === 'markdown' && mode !== 'reading' && view) {
      const { from, to } = view.state.selection.main
      if (to > from) {
        // 焦点守卫：编辑器失焦后 CM 仍保留 selection state，点了别处不该再出 pill。
        const domSel = window.getSelection()
        const inEditor = view.hasFocus || (domSel && !domSel.isCollapsed && !!domSel.anchorNode && view.dom.contains(domSel.anchorNode))
        if (inEditor) {
          const text = view.state.doc.sliceString(from, to)
          if (text.trim()) {
            return {
              text,
              startLine: view.state.doc.lineAt(from).number,
              endLine: view.state.doc.lineAt(Math.max(from, to - 1)).number,
            }
          }
        }
      }
      return null
    }
    // DSL 源码：普通 textarea，选区在元素内部。
    const ta = dslTextareaRef.current
    if (family === 'dsl' && mode === 'source' && ta) {
      if (document.activeElement === ta && ta.selectionEnd > ta.selectionStart) {
        const text = ta.value.slice(ta.selectionStart, ta.selectionEnd)
        if (text.trim()) return { text, ...lineRangeOfSlice(ta.value, ta.selectionStart, ta.selectionEnd) }
      }
      return null
    }
    // 阅读视图等渲染面：DOM 选区文本（无源码行号映射）。
    const domSel = window.getSelection()
    const body = bodyRef.current
    if (domSel && !domSel.isCollapsed && body && domSel.anchorNode && body.contains(domSel.anchorNode)) {
      const text = domSel.toString()
      if (text.trim()) return { text }
    }
    return null
  }, [family, mode])

  // 项目空间文件的 AI 面板是降级说明卡（无 composer / 引用区），选区引用不可达：
  // 探针不注册（⌘L 回落到整文件引用的既有行为），pill 同步不挂载。
  const selectionChatReachable = !node?.spacePath
  useEffect(() => {
    if (!onSelectionProviderChange || !selectionChatReachable) return
    onSelectionProviderChange(resolveSourceSelection)
    return () => onSelectionProviderChange(null)
  }, [onSelectionProviderChange, resolveSourceSelection, selectionChatReachable])

  useEffect(() => {
    if (!node) return
    if (node.spaceFileKind === 'csv') {
      setMode('grid')
      return
    }
    if (node.spaceFileKind && SPACE_KIND_LABEL[node.spaceFileKind]) {
      setMode('view')
      return
    }
    const nextType = fileTypeOf(node)
    if (readOnly) {
      setMode(familyOf(nextType) === 'markdown' ? 'reading' : 'preview')
      return
    }
    setMode(nextType === 'drawio' ? 'preview' : MODES[familyOf(nextType)][0].id)
  }, [node, readOnly])

  useEffect(() => {
    if (!onVisualExporterChange) return
    if (family !== 'visual' || t !== 'excalidraw') {
      onVisualExporterChange(null)
      return
    }
    const exporter: VisualImageExporter = async (items) => {
      const root = bodyRef.current
      const exportBase = boardExporterRef.current
      if (!root) throw new Error('The canvas container is not ready yet.')
      if (!exportBase) throw new Error('The canvas image exporter is not ready yet. Try again shortly.')
      const rect = root.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) throw new Error('The canvas has an invalid size and cannot be exported.')
      const baseDataUrl = await exportBase()
      if (!baseDataUrl) throw new Error('Draw.io did not return a canvas image.')
      const composed = await composeAnnotatedPng(baseDataUrl, items, { width: rect.width, height: rect.height })
      if (!composed) throw new Error('Canvas image composition failed. Try again shortly.')
      return composed
    }
    onVisualExporterChange(exporter)
    return () => onVisualExporterChange(null)
  }, [family, onVisualExporterChange, t])

  // Reading experience: reader preferences (persisted) + outline + scroll-sync,
  // ported from code-scalpel's Codesets Profile reader.
  const isMarkdown = !!t && family === 'markdown'
  const [prefs, setPrefs] = useState<StudioReaderPreferences>(() => readReaderPreferences())
  const [activeHeadingId, setActiveHeadingId] = useState('')
  useEffect(() => {
    writeReaderPreferences(prefs)
  }, [prefs])

  const headings = useMemo(
    () => (isMarkdown ? extractMarkdownHeadings(value, HEADING_PREFIX) : []),
    [isMarkdown, value],
  )

  useEffect(() => {
    setActiveHeadingId(headings[0]?.id || '')
  }, [headings])

  // Active-heading highlight follows scroll — reading mode only (h1..h6 exist in the DOM).
  useEffect(() => {
    const container = scrollRef.current
    if (!container || !isMarkdown || mode !== 'reading' || headings.length === 0) return
    let frame = 0
    const update = () => {
      frame = 0
      const current = findActiveMarkdownHeading(headings, container)
      setActiveHeadingId((prev) => (prev === current ? prev : current))
    }
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(update)
    }
    update()
    container.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      container.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [headings, isMarkdown, mode])

  const jumpToHeading = useCallback(
    (headingId: string) => {
      const container = scrollRef.current
      if (!container) return
      if (mode === 'reading') {
        const target = findMarkdownHeadingElement(container, headingId)
        if (!target) return
        scrollMarkdownHeadingIntoContainer(container, target, { behavior: 'smooth' })
        setActiveHeadingId(headingId)
        return
      }
      // 源码 / Live: scroll the CodeMirror body (laid out full-height inside the same scroll
      // container — .cm-scroller is overflow:visible) to the heading's source line. Use
      // lineBlockAt (height-map based, works for lines OUTSIDE the rendered viewport) rather
      // than coordsAtPos (which returns null for un-rendered lines → the reason a plain
      // top→bottom jump silently did nothing).
      const view = mdViewRef.current
      const heading = headings.find((h) => h.id === headingId)
      if (!view || !heading) return
      const lineNumber = Math.min(heading.line + 1, view.state.doc.lines)
      const pos = view.state.doc.line(lineNumber).from
      const block = view.lineBlockAt(pos)
      const contentTop =
        view.contentDOM.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop
      container.scrollTo({ top: Math.max(0, contentTop + block.top - MARKDOWN_OUTLINE_SCROLL_OFFSET), behavior: 'smooth' })
      setActiveHeadingId(headingId)
    },
    [headings, mode],
  )

  if (!node || (!t && !spaceKind)) {
    // —— 空态增强（T5-C #4）：一句话定位 + 新建 CTA（复用 onCreateDraft，不伪造上传回调）
    // + 上传说明（不可接线就只说明，不放假按钮）+ 快捷键卡。文案全部走 messages。
    const hasFiles = !!recentFiles.length && !!onOpenFile
    const quickTypes: { type: FileType; label: string }[] = [
      { type: 'markdown', label: i18nT('studio.canvas.emptyNewDocument') },
      { type: 'mermaid', label: i18nT('studio.canvas.emptyNewMermaid') },
      { type: 'excalidraw', label: i18nT('studio.canvas.emptyNewWhiteboard') },
    ]
    const shortcuts = [
      { combo: '⌘K / Ctrl+K', label: i18nT('studio.canvas.emptyShortcutJump') },
      { combo: '⌘L / Ctrl+L', label: i18nT('studio.canvas.emptyShortcutReference') },
      { combo: '?', label: i18nT('studio.canvas.emptyShortcutHelp') },
    ]
    return (
      <div className="flex min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <div className="m-auto flex w-full max-w-sm flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100/90 text-gray-400 dark:bg-gray-800">
            <ListTree className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-[15px] font-semibold text-gray-900 dark:text-gray-100">
            {i18nT(hasFiles ? 'studio.canvas.recentFiles' : 'studio.canvas.emptyTitle')}
          </h2>
          {hasFiles ? (
            <div data-testid="studio-recent-files" className="mt-3 w-full divide-y divide-gray-100 rounded-lg border border-gray-200 text-left dark:divide-gray-800 dark:border-gray-700">
              {recentFiles.map((item) => {
                const type = fileTypeOf(item)
                return (
                  <button key={item.id} type="button" onClick={() => onOpenFile(item.id)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-[13px] hover:bg-gray-50 focus-visible:ring-2 dark:hover:bg-gray-800">
                    <FileTypeIcon type={type} />
                    <span className="min-w-0 flex-1 break-words">{item.name}</span>
                    <span className="text-[10px] text-gray-500">{ENGINE_LABEL[type]}</span>
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="mt-1 text-[13px] leading-6 text-gray-500">{i18nT('studio.canvas.emptyDescription')}</p>
          )}
          {!readOnly && onCreateDraft && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {quickTypes.map((item, index) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => void onCreateDraft(null, item.type)}
                  className={
                    index === 0
                      ? 'btn-primary px-3.5 py-1.5 text-[13px]'
                      : 'btn px-3 py-1.5 text-[13px]'
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          {canUploadFiles && (
            <p className="mt-3 text-[11px] leading-snug text-gray-400">{i18nT('studio.canvas.emptyUploadHint')}</p>
          )}
          <div className="mt-5 w-full" data-testid="studio-empty-shortcuts">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
              {i18nT('studio.canvas.emptyShortcutsTitle')}
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5">
              {shortcuts.map((s) => (
                <div
                  key={s.combo}
                  className="flex items-center justify-between gap-4 rounded-lg border border-gray-100 px-3 py-1.5 text-[12px] dark:border-gray-800"
                >
                  <span className="text-gray-500 dark:text-gray-400">{s.label}</span>
                  <kbd className="font-mono text-[11px] text-gray-400">{s.combo}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-none border-b border-gray-100 dark:border-gray-800">
        <div className="flex items-center gap-3 px-4 py-2">
          <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: spaceKind ? SPACE_KIND_COLOR[spaceKind] : ENGINE_COLOR[t!] }} />
          <span className="text-[13px] font-medium">{node.name}</span>
          <span className="font-mono text-[10px] text-gray-400">{spaceKind ? SPACE_KIND_LABEL[spaceKind] : ENGINE_LABEL[t!]}</span>
        </div>
        <div className="flex-1" />
        {/* load-error（评审 D6）：内容没加载出来时，**绝不能**沿用「无改动」这种默认文案。
            那是最危险的谎言——画布是空的、状态显示一切正常，用户于是安心开始输入，
            autosave 随即把空内容盖掉真实文件。这里必须明确告知「没读到、已禁止保存」。 */}
        {!readOnly && saveState === 'load-error' && (
          <>
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
              {zh
                ? '内容加载失败，已禁止保存以免覆盖原文件'
                : 'Failed to load. Saving is disabled to avoid overwriting your file.'}
            </span>
            <button
              onClick={onReloadContent}
              className="rounded-lg border border-rose-300 px-2.5 py-1 text-[12px] font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              {zh ? '重新加载' : 'Reload'}
            </button>
          </>
        )}
        {!readOnly && saveState !== 'load-error' && (
          <>
            <span className="flex items-center gap-1.5 text-[11px] text-gray-400">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  saveState === 'saved' ? 'bg-emerald-500' : saveState === 'saving' ? 'bg-amber-400' : saveState === 'error' ? 'bg-rose-500' : 'bg-gray-300'
                }`}
              />
              {saveState === 'saving' ? (zh ? '保存中...' : 'Saving...') : saveState === 'saved' ? (zh ? '已保存' : 'Saved') : saveState === 'error' ? (zh ? '保存失败，改动可能未同步' : 'Save failed. Changes may not be synced.') : zh ? '无改动' : 'No changes'}
            </span>
            <button
              onClick={onSaveNow}
              className="rounded-lg border border-gray-200 px-2.5 py-1 text-[12px] text-gray-600 hover:border-blue-300 hover:text-blue-600 dark:border-gray-700 dark:text-gray-300"
            >
              {saveState === 'error' ? (zh ? '重试' : 'Retry') : zh ? '保存' : 'Save'}
            </button>
          </>
        )}
        {readOnly && onRequestEdit && (
          <button
            onClick={onRequestEdit}
            data-testid="space-edit-in-studio"
            className="rounded-lg bg-gray-900 px-3 py-1 text-[12px] font-medium text-white hover:bg-gray-700 dark:bg-gray-100 dark:text-gray-900"
          >
            {zh ? '编辑' : 'Edit'}
          </button>
        )}
        {hasModeTabs && (
          <div
            role="tablist"
            aria-label={i18nT('studio.canvas.modeTabsLabel')}
            onKeyDown={onModeTabsKeyDown}
            className="flex items-center rounded-lg bg-gray-100 p-0.5 text-[12px] dark:bg-gray-800"
          >
            {modeOptions.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                id={modeTabId(m.id)}
                aria-selected={mode === m.id}
                aria-controls={MODE_PANEL_ID}
                tabIndex={mode === m.id ? 0 : -1}
                onClick={() => setMode(m.id)}
                className={`rounded-md px-2.5 py-1 transition ${
                  mode === m.id
                    ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-950 dark:text-gray-100'
                    : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
              >
                {zh ? m.zh : m.label}
              </button>
            ))}
          </div>
        )}
        {!readOnly && !spaceKind && (
          <div className="flex items-center gap-0.5 rounded-lg border border-gray-200 p-0.5 dark:border-gray-800">
            {TOOLS.map((x) => (
              <button
                key={x.id}
                onClick={() => setTool(x.id)}
                title={zh ? x.zh : x.label}
                className={`rounded-md px-2 py-1 text-[12px] transition ${
                  tool === x.id
                    ? 'bg-emerald-500 text-white'
                    : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                {zh ? x.zh : x.label}
              </button>
            ))}
          </div>
        )}
          {isMarkdown && (
            <MarkdownStyleMenu
              preferences={prefs}
              onTypographyChange={(typography) => setPrefs((p) => ({ ...p, typography }))}
              onLineSpacingChange={(lineSpacing) => setPrefs((p) => ({ ...p, lineSpacing }))}
              onSmallTextChange={(smallText) => setPrefs((p) => ({ ...p, smallText }))}
              onFullWidthChange={(fullWidth) => setPrefs((p) => ({ ...p, fullWidth }))}
              onOutlineOpenChange={(outlineOpen) => setPrefs((p) => ({ ...p, outlineOpen }))}
            />
          )}
        </div>
        {node.kind === 'document' && node.refId && !node.spacePath ? (
          <div className="empty:hidden border-t border-gray-100 px-4 py-2 dark:border-gray-800">
            <ParadigmSoulStrip assetKind="document" assetId={node.refId} variant="compact" />
          </div>
        ) : null}
      </div>

      <div className="flex min-h-0 flex-1">
        {isMarkdown &&
          (prefs.outlineOpen ? (
            <aside className="hidden min-h-0 w-[248px] flex-none flex-col border-r border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-950 lg:flex">
              <div className="flex h-10 flex-none items-center justify-between border-b border-gray-100 px-3 dark:border-gray-800">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  <ListTree size={13} /> {zh ? '大纲' : 'Outline'}
                </span>
                <button
                  onClick={() => setPrefs((p) => ({ ...p, outlineOpen: false }))}
                  title={zh ? '折叠大纲' : 'Collapse outline'}
                  className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                >
                  <ChevronsLeft size={14} />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <MarkdownOutline
                  headings={headings}
                  activeHeadingId={activeHeadingId}
                  onJump={(headingId, event) => {
                    event.preventDefault()
                    jumpToHeading(headingId)
                  }}
                />
              </div>
            </aside>
          ) : (
            <div className="hidden w-9 flex-none flex-col items-center border-r border-gray-100 py-3 dark:border-gray-800 lg:flex">
              <button
                onClick={() => setPrefs((p) => ({ ...p, outlineOpen: true }))}
                title={zh ? '展开大纲' : 'Expand outline'}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              >
                <ChevronsRight size={16} />
              </button>
            </div>
          ))}

        <div
          ref={bodyRef}
          role={hasModeTabs ? 'tabpanel' : undefined}
          id={hasModeTabs ? MODE_PANEL_ID : undefined}
          aria-labelledby={hasModeTabs ? modeTabId(mode) : undefined}
          className="relative min-h-0 flex-1 overflow-hidden bg-gray-50/40 dark:bg-gray-950"
        >
        {/* aiBusy 明示（T5-C #8）：不遮挡操作的角标；切换能力保留（D-1 机制不动）。 */}
        {annotationsProcessing && (
          <div
            data-testid="studio-ai-busy-badge"
            role="status"
            className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-medium text-amber-700 shadow-sm dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
          >
            {i18nT('studio.canvas.aiBusyBadge')}
          </div>
        )}
        {spaceKind ? (
          <div className="h-full w-full">
            {spaceKind === 'csv' && (
              <CsvEditor draft={value} setDraft={onChange} mode={mode === 'text' ? 'text' : 'grid'} readOnly={readOnly} />
            )}
            {(spaceKind === 'image' || spaceKind === 'svg') && (
              <ImageViewer
                fileKind={spaceKind}
                content={value}
                name={node.name}
                mimeType={undefined}
                extension={node.name.split('.').pop()}
              />
            )}
            {spaceKind === 'unknown' && (
              <pre className="h-full overflow-auto whitespace-pre-wrap px-6 py-6 font-mono text-[13px] leading-relaxed text-gray-700 dark:text-gray-300">
                {value}
              </pre>
            )}
          </div>
        ) : family === 'visual' ? (
          <div className="h-full w-full">
            {t === 'excalidraw' && (
              <ExcalidrawBoard
                key={node.id}
                documentKey={node.id}
                value={value}
                commitMeta={commitMeta}
                readOnly={mode === 'preview'}
                onChange={onChange}
                onExporterChange={setBoardExporter}
                onHitterChange={setExcalidrawHitter}
              />
            )}
            {t === 'drawio' && (
              <DrawioBoard
                key={node.id}
                value={value}
                commitMeta={commitMeta}
                readOnly={mode !== 'edit'}
                onChange={onChange}
                onGraphHitterChange={setDrawioGraphHitter}
              />
            )}
          </div>
        ) : (
          <div ref={scrollRef} className="h-full overflow-y-auto">
            {family === 'markdown' && (
              <MarkdownEditor
                value={value}
                mode={mode}
                onChange={onChange}
                onViewChange={(v) => (mdViewRef.current = v)}
                preferences={prefs}
                headingIdPrefix={HEADING_PREFIX}
              />
            )}
            {family === 'dsl' && mode === 'source' && (
              <textarea
                ref={dslTextareaRef}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                spellCheck={false}
                className="block h-full w-full resize-none bg-transparent px-6 py-6 font-mono text-[13px] leading-relaxed outline-none"
              />
            )}
            {family === 'dsl' && mode !== 'source' && t === 'mermaid' && <MermaidPreview source={value} />}
            {family === 'dsl' && mode !== 'source' && (t === 'd2' || t === 'plantuml') && (
              <ServerRenderPreview engine={t} source={value} />
            )}
            {family === 'dsl' && mode !== 'source' && t === 'graphviz' && <GraphvizPreview source={value} />}
            {family === 'dsl' && mode !== 'source' && t === 'markmap' && <MarkmapPreview key={node.id} source={value} />}
          </div>
        )}
        {!readOnly && !spaceKind && (
          <AnnotationOverlay
            tool={tool}
            nodeId={node.id}
            annotations={annotations}
            annotationsProcessing={annotationsProcessing}
            onCommit={onCommitAnnotation}
            onDone={() => setTool('cursor')}
            resolve={resolveSelection}
          />
        )}
        {onAddSelectionReference && selectionChatReachable && !spaceKind && family !== 'visual' && (
          <SelectionToChat containerRef={bodyRef} resolve={resolveSourceSelection} onAdd={onAddSelectionReference} />
        )}
        </div>
      </div>
    </div>
  )
}
