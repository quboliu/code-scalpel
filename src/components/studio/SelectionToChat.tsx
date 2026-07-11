'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { MessageSquarePlus } from 'lucide-react'

import type { SourceSelectionPayload, SourceSelectionProvider } from '@/lib/studio/sourceSelection'
import { useI18n } from '@/lib/i18n'

/* Cursor 式「加入对话」浮动 pill：源码 / Live / 阅读视图里选中文本时，浮现在选区
   上方；点击（或 ⌘L，见 StudioShell）把选中的源码文本作为上下文引用加进 AI 面板。

   内容真值由 CanvasPane 注入的 resolve() 决定（CM6 取 state、textarea 取切片），
   本组件只管「何时出现 / 出现在哪」：
   - 定位优先用 DOM 选区 rect（CM6 源码/Live、阅读视图都是真实 DOM 选区）；
   - DSL textarea 的选区没有 DOM rect，退化锚定到容器内最后一次 pointerup 位置。 */

const PILL_W = 132
const PILL_H = 30

export default function SelectionToChat({
  containerRef,
  resolve,
  onAdd,
}: {
  /** 定位坐标系：CanvasPane 的 bodyRef（position:relative 容器）。 */
  containerRef: React.RefObject<HTMLDivElement | null>
  /** 当前活动选区（无有效选区返回 null）。 */
  resolve: SourceSelectionProvider
  onAdd: (sel: SourceSelectionPayload) => void
}) {
  const { locale } = useI18n()
  const zh = locale === 'zh'
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const payloadRef = useRef<SourceSelectionPayload | null>(null)
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null)
  const frameRef = useRef(0)
  // 拖拽选择进行中不出 pill（Cursor 同款：松开鼠标才浮现，避免挡住拖选路径）。
  const draggingRef = useRef(false)
  // 已加入引用的选区不再重现 pill（点击 pill 不塌选区，容器 pointerup 会触发重算）。
  const consumedKeyRef = useRef<string | null>(null)

  const selKey = (sel: SourceSelectionPayload) => `${sel.startLine ?? '?'}:${sel.endLine ?? '?'}:${sel.text}`

  const recompute = useCallback(() => {
    frameRef.current = 0
    const container = containerRef.current
    if (!container || draggingRef.current) {
      setPos(null)
      return
    }
    const sel = resolve()
    if (!sel || !sel.text.trim()) {
      payloadRef.current = null
      consumedKeyRef.current = null
      setPos(null)
      return
    }
    if (consumedKeyRef.current === selKey(sel)) {
      setPos(null)
      return
    }
    consumedKeyRef.current = null
    payloadRef.current = sel

    // 锚点：DOM 选区 rect（选区须落在本容器内）→ 退化为容器内最后一次 pointerup。
    const cbox = container.getBoundingClientRect()
    let anchor: { left: number; top: number; right: number } | null = null
    const domSel = window.getSelection()
    if (domSel && !domSel.isCollapsed && domSel.rangeCount > 0 && domSel.anchorNode && container.contains(domSel.anchorNode)) {
      const r = domSel.getRangeAt(0).getBoundingClientRect()
      if (r.width > 0 || r.height > 0) anchor = { left: r.left, top: r.top, right: r.right }
    }
    if (!anchor && lastPointerRef.current) {
      const p = lastPointerRef.current
      anchor = { left: p.x, top: p.y, right: p.x }
    }
    if (!anchor) {
      setPos(null)
      return
    }

    // 选区上方右端；越界翻转/夹取到容器内。
    let top = anchor.top - cbox.top - PILL_H - 8
    if (top < 4) top = anchor.top - cbox.top + 24
    top = Math.min(Math.max(top, 4), cbox.height - PILL_H - 4)
    const left = Math.min(Math.max(anchor.right - cbox.left - PILL_W / 2, 8), cbox.width - PILL_W - 8)
    setPos({ left, top })
  }, [containerRef, resolve])

  const schedule = useCallback(() => {
    if (frameRef.current) return
    frameRef.current = window.requestAnimationFrame(recompute)
  }, [recompute])

  useEffect(() => {
    const container = containerRef.current
    const onPointerDown = (e: PointerEvent) => {
      // pill 自身的按下不算「开始拖选」——先卸载会吞掉后续 click。
      if ((e.target as Element | null)?.closest?.('[data-testid="studio-add-selection"]')) return
      draggingRef.current = true
      setPos(null)
    }
    const onPointerUp = (e: PointerEvent) => {
      draggingRef.current = false
      lastPointerRef.current = { x: e.clientX, y: e.clientY }
      schedule()
    }
    document.addEventListener('selectionchange', schedule)
    window.addEventListener('resize', schedule)
    // pointerup 挂 window：拖选可能在容器外松手，容器级监听会漏掉复位。
    window.addEventListener('pointerup', onPointerUp)
    // scroll 不冒泡但可捕获：内层滚动容器滚动时选区 rect 移动，需要重定位。
    container?.addEventListener('scroll', schedule, { capture: true, passive: true })
    container?.addEventListener('pointerdown', onPointerDown)
    // keyup 兜底 textarea 的键盘扩选（部分浏览器对 textarea 不派发 selectionchange）。
    container?.addEventListener('keyup', schedule)
    schedule()
    return () => {
      document.removeEventListener('selectionchange', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('pointerup', onPointerUp)
      container?.removeEventListener('scroll', schedule, { capture: true })
      container?.removeEventListener('pointerdown', onPointerDown)
      container?.removeEventListener('keyup', schedule)
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedule])

  if (!pos) return null

  return (
    <button
      type="button"
      data-testid="studio-add-selection"
      // mousedown 默认会塌掉编辑器选区，必须拦住，click 里才拿得到选区。
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        const sel = payloadRef.current
        if (sel) {
          onAdd(sel)
          consumedKeyRef.current = selKey(sel)
        }
        setPos(null)
      }}
      className="absolute z-20 flex items-center gap-1.5 rounded-full bg-gray-900 py-1.5 pl-2.5 pr-2 text-[12px] font-medium text-white shadow-lg transition hover:bg-gray-700 dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-300"
      style={{ left: pos.left, top: pos.top, height: PILL_H }}
    >
      <MessageSquarePlus size={13} className="flex-none" />
      {zh ? '加入对话' : 'Add to chat'}
      <kbd className="rounded bg-white/20 px-1 font-mono text-[10px] dark:bg-gray-900/15">⌘L</kbd>
    </button>
  )
}
