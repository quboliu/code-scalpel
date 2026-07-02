'use client'

import { useEffect, useState } from 'react'

import { fileTypeOf, familyOf, type StudioNode, type FileType } from '@/lib/studio/store'
import { createUuidV4 } from '@/lib/clientId'
import { markKindLabel, type CanvasAnnotation } from '@/lib/studio/annotations'
import { buildCaptureBundle, type BundledAnnotation } from '@/lib/studio/captureBundle'
import { NO_VISION_NOTICE } from '@/lib/studio/capabilities'
import { fetchStudioCapabilities, requestStudioEdit } from '@/lib/studio/studioEdit'
import {
  streamDrawAgent,
  extractFencedSource,
  diagramSetIdForDrawAgent,
  type DrawAgentAnnotation,
  type DrawAgentImage,
} from '@/lib/studio/drawAgent'
import { isDrawioMxXml } from '@/lib/studio/drawioSource'
import { renderableStreamingSnapshot } from '@/lib/studio/streamingSnapshot'
import {
  createDocPlan,
  generateDocPlan,
  applyDocProposal,
  rejectDocProposal,
  buildSelectionAnchor,
} from '@/lib/studio/docCreation'
import DocDiff from '@/components/studio/editors/DocDiff'
import { AtSign, ChevronsRight } from 'lucide-react'

export type ChatReference = { id: string; name: string; content: string }

/* Right pane: the AI co-creation panel ("小艾"), ③c. On send it assembles the Capture
   bundle (live source + attached selections) and calls the capability-aware backend
   (studio/edit): source-backed types come back as an edited-source proposal with
   一键应用/忽略 → re-render; visual boards come back as a textual suggestion. Degrades to
   an echo when the backend edit endpoint isn't deployed yet. Reminds the user when no
   vision model is configured (images can't be parsed/used). */

const QUICK = ['润色', '扩写', '转图表', '修复语法', '总结']

type Msg = {
  role: 'user' | 'assistant'
  text: string
  attached?: BundledAnnotation[]
  sourceChars?: number
  editedSource?: string | null
  applied?: boolean
  streaming?: boolean
  thoughts?: string[]
  appliedDiagram?: boolean
  proposalId?: string
  diffOriginal?: string
}

export default function AiPanel({
  node,
  annotations,
  onRemoveAnnotation,
  references,
  onRemoveReference,
  source,
  onClearAnnotations,
  onApplyEdit,
  onSpawnDiagram,
  onStreamSource,
  onFlushSave,
  visionAvailable,
  exportAnnotatedImage,
  onBusyChange,
  onCollapse,
}: {
  node: StudioNode | null
  annotations: CanvasAnnotation[]
  onRemoveAnnotation: (id: string) => void
  references: ChatReference[]
  onRemoveReference: (id: string) => void
  source: string
  onClearAnnotations: () => void
  onApplyEdit: (editedSource: string) => void
  onSpawnDiagram: (name: string, engine: FileType, source: string) => Promise<void>
  onStreamSource: (s: string) => void
  onFlushSave: () => Promise<void>
  visionAvailable: boolean
  exportAnnotatedImage?: (annotations: CanvasAnnotation[]) => Promise<DrawAgentImage | null>
  onBusyChange?: (busy: boolean) => void
  onCollapse?: () => void
}) {
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Msg[]>([])
  const [busy, setBusy] = useState(false)
  const [backendUp, setBackendUp] = useState(false)
  const [convId, setConvId] = useState(() => createUuidV4())

  useEffect(() => {
    let alive = true
    fetchStudioCapabilities().then((c) => {
      if (!alive) return
      setBackendUp(!!c)
    })
    return () => {
      alive = false
    }
  }, [])

  function setPanelBusy(nextBusy: boolean) {
    setBusy(nextBusy)
    onBusyChange?.(nextBusy)
  }

  // Fresh conversation + cleared chat when switching files.
  useEffect(() => {
    setConvId(createUuidV4())
    setMessages([])
  }, [node?.id])

  function updateLastAssistant(patch: Partial<Msg>) {
    setMessages((m) => {
      const i = m.length - 1
      if (i < 0 || m[i].role !== 'assistant') return m
      const next = m.slice()
      next[i] = { ...next[i], ...patch }
      return next
    })
  }

  function send(text: string) {
    if (!node || busy) return
    if (familyOf(fileTypeOf(node)) === 'markdown') sendDoc(text)
    else sendDiagram(text)
  }

  // Diagram files: stream draw-agent → render the source live onto the canvas (v1→v2 fusion).
  async function sendDiagram(text: string) {
    const instruction = text.trim()
    if ((!instruction && annotations.length === 0) || !node) return
    const engine = fileTypeOf(node)
    const attachedAnnotations = annotations
    const drawioHasUnresolvedAnnotations =
      engine === 'drawio' && attachedAnnotations.length > 0 && attachedAnnotations.every((a) => (a.targets?.length ?? 0) === 0)
    if (drawioHasUnresolvedAnnotations) {
      setMessages((m) => [
        ...m,
        { role: 'user', text: instruction || '（按画布批注修改）' },
        { role: 'assistant', text: '没框中任何节点，请重新框选或直接点选要改的节点。' },
      ])
      setInput('')
      return
    }
    const apiAnnotations: DrawAgentAnnotation[] = attachedAnnotations.map((a) => ({
      kind: a.mark.kind,
      region: a.region,
      comment: a.comment || undefined,
      selected_text: a.capture?.selectedText || undefined,
      targets: a.targets?.map((target) => ({
        cell_id: target.cellId,
        cell_kind: target.cellKind,
        confidence: target.confidence,
      })),
    }))
    // Fold canvas annotations (框选/画笔/评论) + references into the message so the AI
    // edits exactly what the user marked.
    const annLines = attachedAnnotations.map((a, i) => {
      const label = a.targets?.length
        ? a.targets.map((target) => `${target.cellKind}:${target.cellId}`).join(' / ')
        : a.capture?.selectedText
          ? `「${a.capture.selectedText.slice(0, 80)}」`
          : `[${markKindLabel(a.mark)}]`
      return `- #${i + 1} ${label}${a.comment ? '：' + a.comment : ''}`
    })
    const refBlock = references.length
      ? '\n\n[参考资料]\n' + references.map((r) => `### ${r.name}\n${r.content}`).join('\n\n')
      : ''
    let message = instruction
    if (annLines.length) message = (instruction ? instruction + '\n\n' : '') + '针对画布上选中的部分：\n' + annLines.join('\n')
    message += refBlock
    setMessages((m) => [
      ...m,
      { role: 'user', text: instruction || '（按画布批注修改）' },
      { role: 'assistant', text: '', streaming: true, thoughts: [] },
    ])
    setInput('')
    setPanelBusy(true)
    let assistantText = ''
    const thoughts: string[] = []
    let srcBuf = ''
    let appliedSource = false
    let images: DrawAgentImage[] | undefined
    const applyStreamSource = (nextSource: string): boolean => {
      const snapshot = renderableStreamingSnapshot(engine, nextSource)
      if (snapshot == null) return false
      onStreamSource(snapshot)
      return true
    }
    const applyFinalSource = (nextSource: string) => {
      const snapshot = renderableStreamingSnapshot(engine, nextSource)
      if ((engine === 'drawio' || engine === 'excalidraw') && snapshot == null) {
        throw new Error(`${engine === 'drawio' ? 'Draw.io' : 'Excalidraw'} 输出还不是完整可渲染源码`)
      }
      const finalSource = snapshot ?? nextSource
      if (engine === 'drawio' && finalSource.trim() && !isDrawioMxXml(finalSource)) {
        throw new Error('拒绝写入 Draw.io 非 mxXML 内容')
      }
      onApplyEdit(finalSource)
      appliedSource = true
    }
    try {
      if (engine === 'excalidraw' && attachedAnnotations.length > 0 && visionAvailable) {
        if (!exportAnnotatedImage) {
          throw new Error('无法导出画布图片：导出器尚未就绪，请稍候重试。')
        }
        const image = await exportAnnotatedImage(attachedAnnotations)
        if (!image?.data_base64) {
          throw new Error('无法导出画布图片，请稍候重试。')
        }
        images = [image]
      }
      await streamDrawAgent(
        {
          engine,
          source,
          message,
          images,
          annotations: apiAnnotations.length ? apiAnnotations : undefined,
          conversation_id: convId,
          diagram_set_id: diagramSetIdForDrawAgent(node),
        },
        {
          onChatDelta: (t) => {
            assistantText += t
            updateLastAssistant({ text: assistantText })
          },
          onThought: (t) => {
            thoughts.push(t)
            updateLastAssistant({ thoughts: [...thoughts] })
          },
          onSourceDelta: (c) => {
            srcBuf += c
            if (applyStreamSource(srcBuf)) appliedSource = true
          },
          onSourceFinal: (s) => {
            srcBuf = s
            applyFinalSource(s)
          },
          onError: (e) => {
            assistantText += `${assistantText ? '\n\n' : ''}⚠️ ${e.reason || e.message || '生成出错'}${e.hint ? '\n提示：' + e.hint : ''}`
            updateLastAssistant({ text: assistantText })
          },
        },
      )
      let finalText = assistantText
      if (!appliedSource) {
        // Some turns answer with the source fenced in prose instead of source.* events.
        const ext = extractFencedSource(assistantText)
        if (ext) {
          applyFinalSource(ext.source)
          finalText = ext.rest || '已根据回复更新画布。'
        }
      }
      updateLastAssistant({
        text: finalText || (appliedSource ? '已更新画布。' : '（无输出）'),
        streaming: false,
        appliedDiagram: appliedSource,
      })
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      const prefix = engine === 'excalidraw' && attachedAnnotations.length > 0 && visionAvailable && !images ? '' : '出错了：'
      updateLastAssistant({ text: `${prefix}${message}`, streaming: false })
    } finally {
      onClearAnnotations()
      setPanelBusy(false)
    }
  }

  // Markdown files: drive doc-creation (plan → proposal → inline diff → apply/reject).
  async function sendDoc(text: string) {
    const instruction = text.trim()
    if ((!instruction && annotations.length === 0) || !node?.refId || busy) return
    const baseline = source
    const docId = node.refId
    const annComments = annotations.map((a) => a.comment).filter(Boolean)
    const anchorSel = annotations.find((a) => a.capture?.selectedText)?.capture?.selectedText
    const selectionAnchor = anchorSel ? buildSelectionAnchor(baseline, anchorSel) : undefined
    const refBlock = references.length
      ? '\n\n[参考资料（仅作上下文）]\n' + references.map((r) => `### ${r.name}\n${r.content}`).join('\n\n')
      : ''
    let goal = instruction
    if (annComments.length) goal = (goal ? goal + '\n' : '') + annComments.map((c) => `- ${c}`).join('\n')
    goal += refBlock

    setMessages((m) => [...m, { role: 'user', text: instruction || '（按批注修改）' }])
    setInput('')
    onClearAnnotations()

    if (!backendUp) {
      setMessages((m) => [...m, { role: 'assistant', text: '后端未上线，无法生成提案。' }])
      return
    }

    setPanelBusy(true)
    try {
      await onFlushSave()
      const plan = await createDocPlan({
        targetDocumentId: docId,
        goal,
        operationIntent: selectionAnchor ? 'replace_range' : 'rewrite_document',
        selectionAnchor,
      })
      const proposal = await generateDocPlan(plan.id)
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          text: proposal.summary || '已生成修改提案，请预览 diff 后应用。',
          proposalId: proposal.id,
          editedSource: proposal.preview_markdown,
          diffOriginal: baseline,
        },
      ])
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', text: '出错了：' + (e instanceof Error ? e.message : String(e)) }])
    } finally {
      setPanelBusy(false)
    }
  }

  // 转图表: generate a mermaid diagram from the current document and spawn it as a new file.
  async function convertToDiagram() {
    if (!node || busy) return
    if (!backendUp) {
      setMessages((m) => [...m, { role: 'assistant', text: '后端编辑端点未上线，转图表暂不可用。' }])
      return
    }
    const engine: FileType = 'mermaid'
    const bundle = buildCaptureBundle(engine, '', [], engine)
    const instr = `根据下面这份「${node.name}」的内容，生成一张 ${engine} 图来表达它的结构 / 流程。只输出图源码，不要解释。\n\n${source}`
    setMessages((m) => [...m, { role: 'user', text: '转图表 → mermaid' }])
    setPanelBusy(true)
    try {
      setMessages((m) => [...m, { role: 'assistant', text: '正在生成 mermaid 图…', streaming: true, thoughts: [] }])
      const thoughts: string[] = []
      let streamedSource = ''
      const r = await requestStudioEdit(bundle, instr, {
        onThought: (text) => {
          if (!text) return
          thoughts.push(text)
          updateLastAssistant({ thoughts: [...thoughts] })
        },
        onSourceDelta: (_chunk, accumulated) => {
          streamedSource = accumulated
          updateLastAssistant({ text: `正在生成 mermaid 图…\n\n${accumulated.slice(-800)}`, streaming: true })
        },
        onSourceFinal: (source) => {
          if (source) streamedSource = source
        },
        onError: (error) => {
          updateLastAssistant({ text: '出错了：' + (error.message || error.reason || '生成出错'), streaming: false })
        },
      })
      const finalSource = r.editedSource || streamedSource
      if (finalSource && finalSource.trim()) {
        await onSpawnDiagram(`${node.name} · 图`, engine, finalSource)
        updateLastAssistant({ text: `已生成 mermaid 图并新建文件「${node.name} · 图」，已为你打开。`, streaming: false })
      } else {
        updateLastAssistant({ text: r.rationale || '未能生成图。', streaming: false })
      }
    } catch (e) {
      updateLastAssistant({ text: '出错了：' + (e instanceof Error ? e.message : String(e)), streaming: false })
    } finally {
      setPanelBusy(false)
    }
  }

  async function apply(i: number, msg: Msg) {
    if (msg.proposalId) {
      setPanelBusy(true)
      try {
        const r = await applyDocProposal(msg.proposalId)
        onApplyEdit(r.markdown)
        setMessages((m) => m.map((x, idx) => (idx === i ? { ...x, applied: true } : x)))
      } catch (e) {
        setMessages((m) => [...m, { role: 'assistant', text: '应用失败：' + (e instanceof Error ? e.message : String(e)) }])
      } finally {
        setPanelBusy(false)
      }
    } else if (msg.editedSource != null) {
      onApplyEdit(msg.editedSource)
      setMessages((m) => m.map((x, idx) => (idx === i ? { ...x, applied: true } : x)))
    }
  }
  function ignore(i: number, msg: Msg) {
    if (msg.proposalId) rejectDocProposal(msg.proposalId).catch(() => {})
    setMessages((m) => m.map((x, idx) => (idx === i ? { ...x, editedSource: null } : x)))
  }

  const currentFamily = node ? familyOf(fileTypeOf(node)) : 'markdown'
  const showNoVisionNotice = currentFamily === 'visual' && annotations.length > 0 && !visionAvailable

  return (
    <section className="flex h-full min-h-0 w-[360px] flex-none flex-col border-l border-gray-100 dark:border-gray-800">
      <div className="flex flex-none items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
        <span className="text-emerald-500">✦</span>
        <span className="text-[13px] font-semibold">AI 协作</span>
        <span className="ml-auto flex items-center gap-2 text-[11px]">
          {showNoVisionNotice && (
            <span
              className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
              title={NO_VISION_NOTICE}
            >
              视觉未配置
            </span>
          )}
          <span className="flex items-center gap-1.5 text-gray-400">
            <span className={`h-1.5 w-1.5 rounded-full ${backendUp ? 'bg-emerald-500' : 'bg-gray-300'}`} />
            {backendUp ? '在线' : '离线'}
          </span>
          {onCollapse && (
            <button
              onClick={onCollapse}
              className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              title="收起 AI 协作"
            >
              <ChevronsRight size={14} />
            </button>
          )}
        </span>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 text-[13px]">
        {messages.length === 0 && (
          <div className="rounded-xl bg-gray-50 p-3 leading-relaxed text-gray-600 dark:bg-gray-900 dark:text-gray-300">
            你好，我是你的创作助手「小艾」。在画布上圈一圈、框一框，或点选任意元素，把它连同上下文交给我，我来帮你做针对性修改。
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex flex-col items-end' : ''}>
            <div
              className={
                m.role === 'user'
                  ? 'max-w-[90%] rounded-xl bg-blue-600 px-3 py-2 text-white'
                  : 'max-w-[95%] whitespace-pre-wrap rounded-xl bg-gray-50 px-3 py-2 leading-relaxed text-gray-600 dark:bg-gray-900 dark:text-gray-300'
              }
            >
              {m.text || (m.streaming ? '小艾创作中…' : '')}
              {m.role === 'user' && m.attached && m.attached.length > 0 && (
                <div className="mt-1 text-[10px] text-blue-100">
                  已附 {m.attached.length} 处选区 · 源码 {m.sourceChars ?? 0} 字
                </div>
              )}
            </div>
            {m.role === 'assistant' && m.thoughts && m.thoughts.length > 0 && (
              <div className="mt-1 max-w-[95%] space-y-0.5">
                {m.thoughts.map((th, k) => (
                  <div key={k} className="text-[11px] italic leading-snug text-gray-400">
                    · {th}
                  </div>
                ))}
              </div>
            )}
            {m.role === 'assistant' && m.appliedDiagram && (
              <div className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">✓ 已更新画布</div>
            )}
            {m.role === 'assistant' && m.editedSource != null && !m.applied && (
              <div className="mt-1.5 w-full max-w-[95%] space-y-1.5">
                {m.diffOriginal != null && <DocDiff original={m.diffOriginal} proposed={m.editedSource} />}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => apply(i, m)}
                    disabled={busy}
                    className="rounded-lg bg-gray-900 px-3 py-1 text-[12px] text-white disabled:opacity-50 dark:bg-gray-100 dark:text-gray-900"
                  >
                    一键应用
                  </button>
                  <button
                    onClick={() => ignore(i, m)}
                    className="rounded-lg px-3 py-1 text-[12px] text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    忽略
                  </button>
                </div>
              </div>
            )}
            {m.role === 'assistant' && m.applied && (
              <div className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">✓ 已应用到画布</div>
            )}
          </div>
        ))}
        {busy && <div className="text-[12px] text-gray-400">小艾思考中…</div>}
      </div>

      {references.length > 0 && (
        <div className="flex-none space-y-1.5 border-t border-gray-100 px-4 py-2 dark:border-gray-800">
          <div className="text-[11px] font-medium text-gray-400">上下文引用 · {references.length}</div>
          {references.map((r) => (
            <div
              key={r.id}
              className="group flex items-center gap-2 rounded-lg border border-gray-200 px-2.5 py-1 dark:border-gray-800"
            >
              <AtSign size={12} className="flex-none text-blue-500" />
              <span className="flex-1 truncate text-[12px] text-gray-600 dark:text-gray-300">{r.name}</span>
              <button
                onClick={() => onRemoveReference(r.id)}
                className="hidden flex-none text-gray-400 hover:text-rose-500 group-hover:block"
                title="移除"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {annotations.length > 0 && (
        <div className="flex-none space-y-1.5 border-t border-gray-100 px-4 py-2 dark:border-gray-800">
          <div className="text-[11px] font-medium text-gray-400">已附上选区 · {annotations.length}</div>
          {annotations.map((a) => (
            <div
              key={a.id}
              className="group flex items-start gap-2 rounded-lg border border-gray-200 px-2.5 py-1.5 dark:border-gray-800"
            >
              <span className="mt-0.5 flex-none rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                {markKindLabel(a.mark)}
              </span>
              <span className="flex-1 text-[12px] leading-relaxed text-gray-600 dark:text-gray-300">
                {a.comment || '（无批注）'}
              </span>
              <button
                onClick={() => onRemoveAnnotation(a.id)}
                className="hidden flex-none text-gray-400 hover:text-rose-500 group-hover:block"
                title="移除"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex-none border-t border-gray-100 p-3 dark:border-gray-800">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {QUICK.map((q) => (
            <button
              key={q}
              onClick={() => (q === '转图表' ? convertToDiagram() : send(q))}
              disabled={!node || busy}
              className="rounded-full border border-gray-200 px-2.5 py-1 text-[11px] text-gray-600 hover:border-blue-300 hover:text-blue-600 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300"
            >
              {q}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2 rounded-xl border border-gray-200 p-2 dark:border-gray-800">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send(input)
              }
            }}
            rows={2}
            placeholder={node ? '向 AI 描述你想要的修改…' : '选择文件后开始创作…'}
            className="w-full resize-none bg-transparent text-[13px] outline-none"
          />
          <button
            onClick={() => send(input)}
            disabled={!node || busy}
            className="flex-none rounded-lg bg-blue-600 px-2.5 py-1.5 text-white disabled:opacity-40"
            title="发送"
          >
            ↑
          </button>
        </div>
      </div>
    </section>
  )
}
