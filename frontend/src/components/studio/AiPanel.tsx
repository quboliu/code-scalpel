'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  Composer,
  isParadigmComposerReference,
  serializeParadigmReferences,
} from '@/components/composer'
import type { ComposerCommand, ComposerReference } from '@/components/composer'
import { buildDrawRegistry } from '@/components/draw/drawRegistry'
import { fileTypeOf, familyOf, type StudioNode, type FileType } from '@/lib/studio/store'
import { createUuidV4 } from '@/lib/clientId'
import { markKindLabel, type CanvasAnnotation } from '@/lib/studio/annotations'
import { buildCaptureBundle, type BundledAnnotation } from '@/lib/studio/captureBundle'
import { NO_VISION_NOTICE } from '@/lib/studio/capabilities'
import { useI18n } from '@/lib/i18n'
import type { ResolvedParadigmReference } from '@/lib/api'
import { fetchStudioCapabilities, requestStudioEdit } from '@/lib/studio/studioEdit'
import {
  streamDrawAgent,
  extractFencedSource,
  diagramSetIdForDrawAgent,
  type DrawAgentAnnotation,
  type DrawAgentImage,
} from '@/lib/studio/drawAgent'
import { isDrawioMxXml } from '@/lib/studio/drawioSource'
import {
  MAX_RENDER_RETRIES,
  buildRenderRetryMessage,
  isLocallyValidatable,
  renderStatusBlock,
  validateRenderable,
  type RenderCheck,
} from '@/lib/studio/renderValidate'
import { renderableStreamingSnapshot } from '@/lib/studio/streamingSnapshot'
import {
  createDocPlan,
  generateDocPlan,
  applyDocProposal,
  rejectDocProposal,
  buildSelectionAnchor,
} from '@/lib/studio/docCreation'
import DocDiff from '@/components/studio/editors/DocDiff'
import { ResolvedReferencesIndicator } from '@/components/paradigms/ResolvedReferencesIndicator'
import {
  listDrawConversations,
  getDrawConversation,
  deleteDrawConversation,
  projectConversationMessages,
  type DrawConversationHead,
} from '@/lib/studio/drawConversations'
import { AtSign, ChevronsRight, History, Plus, Trash2 } from 'lucide-react'

export type ChatReference = { id: string; name: string; content: string }

/* Right pane: the AI co-creation panel ("小艾"), ③c. On send it assembles the Capture
   bundle (live source + attached selections) and calls the capability-aware backend
   (studio/edit): source-backed types come back as an edited-source proposal with
   一键应用/忽略 → re-render; visual boards come back as a textual suggestion. Degrades to
   an echo when the backend edit endpoint isn't deployed yet. Reminds the user when no
   vision model is configured (images can't be parsed/used). */

/* 每个文件最近活跃的 conversation_id（SPA 会话内缓存；服务端为真源，刷新后经
   list 端点恢复）。值可能指向尚未在服务端建头的新会话（/clear 或「新会话」后
   未发言）——恢复逻辑将其视为用户刻意的空白会话，不回退到旧会话。 */
const lastConvByNode = new Map<string, string>()

function formatConvTime(iso: string | undefined, zh: boolean): string {
  const t = iso ? new Date(iso).getTime() : NaN
  if (!Number.isFinite(t)) return ''
  const mins = Math.max(0, Math.round((Date.now() - t) / 60000))
  if (mins < 1) return zh ? '刚刚' : 'just now'
  if (mins < 60) return zh ? `${mins} 分钟前` : `${mins}m ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return zh ? `${hours} 小时前` : `${hours}h ago`
  const days = Math.round(hours / 24)
  return zh ? `${days} 天前` : `${days}d ago`
}

const QUICK = [
  { en: 'Polish', zh: '润色' },
  { en: 'Expand', zh: '扩写' },
  { en: 'Diagram', zh: '转图表' },
  { en: 'Fix syntax', zh: '修语法' },
  { en: 'Summarize', zh: '总结' },
]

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
  /** final 产物的渲染校验结果（诚实宣称：ok=false 时不显示「已更新画布」绿标）。 */
  renderCheck?: RenderCheck
  /** 渲染校验失败后的自动修复轮次（1-based，展示「自动修复 n/N」徽标）。 */
  autoRetry?: number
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
  const { locale, t } = useI18n()
  const zh = locale === 'zh'
  const [input, setInput] = useState('')
  const [composerRefs, setComposerRefs] = useState<ComposerReference[]>([])
  const [composerCommand, setComposerCommand] = useState<ComposerCommand | null>(null)
  const [activeParadigmReferences, setActiveParadigmReferences] = useState<ComposerReference[]>([])
  const [resolvedReferences, setResolvedReferences] = useState<ResolvedParadigmReference[]>([])
  const [messages, setMessages] = useState<Msg[]>([])
  const [busy, setBusy] = useState(false)
  const [backendUp, setBackendUp] = useState(false)
  const [convId, setConvId] = useState(() => createUuidV4())
  const [convList, setConvList] = useState<DrawConversationHead[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)

  // in-flight 流的生命周期锚：controller 用于切文件/卸载时中断；nodeIdRef 让
  // 迟到的流写入能核对「任务发起时的文件」——不匹配就丢弃，杜绝跨文件污染
  // （ST 用例 D-1：旧文件的生成结果曾会写进新选中文件并被自动保存持久化）。
  const abortRef = useRef<AbortController | null>(null)
  const nodeIdRef = useRef<string | null>(node?.id ?? null)
  // 最近一次 final 渲染校验结果（服务端引擎 d2/plantuml 的状态注入用缓存，
  // 本地引擎发问时现场校验）。
  const lastRenderCheckRef = useRef<{ engine: FileType; check: RenderCheck } | null>(null)
  useEffect(() => {
    nodeIdRef.current = node?.id ?? null
  }, [node?.id])

  const handleComposerClear = useCallback((): boolean => {
    const fresh = createUuidV4()
    setConvId(fresh)
    // /clear = 归档并新建：旧会话留在服务端历史列表可随时切回；缓存指向新会话，
    // 切走再切回不会立刻复活旧会话。
    if (nodeIdRef.current) lastConvByNode.set(nodeIdRef.current, fresh)
    setMessages([])
    setInput('')
    setComposerCommand(null)
    setComposerRefs([])
    setActiveParadigmReferences([])
    setResolvedReferences([])
    return true
  }, [])

  const engine = node ? fileTypeOf(node) : 'mermaid'
  const studioRegistry = useMemo(
    () =>
      buildDrawRegistry({
        engine,
        labels: {
          codeset: zh ? '代码集' : 'Codeset',
          diagramSet: zh ? '图集' : 'Diagram set',
          cmdClear: zh ? '清空对话' : 'Clear conversation',
          cmdWeb: zh ? '联网搜索' : 'Web search',
          cmdFullscreen: zh ? '全屏' : 'Fullscreen',
        },
        paradigmReferences: {
          labels: {
            paradigmKind: t('composer.kind.paradigm'),
            assetKind: t('composer.kind.asset'),
            paradigmSection: t('composer.paradigmPicker.ownedGroup'),
            assetSection: t('composer.paradigmPicker.linkedAssetGroup'),
            paradigmBrowseTab: t('composer.paradigmPicker.paradigmTab'),
            assetBrowseTab: t('composer.paradigmPicker.assetTab'),
          },
          formatAssetSubtitle: (count) => t('composer.paradigmPicker.assetChip', { count }),
        },
        onClear: handleComposerClear,
      }),
    [engine, zh, t, handleComposerClear],
  )

  // send 每次渲染重建、闭包总是新鲜；经 ref 调用让本回调无需把 annotations/
  // source/references 列进依赖。旧实现依赖数组手工维护 [input, node, busy]，
  // 用户「先打字 → 再画标注 → 点发送」会用陈旧闭包发出丢失标注的请求
  // （ST 用例 D-2）。
  const sendRef = useRef<(text: string) => void>(() => {})
  useEffect(() => {
    sendRef.current = send
  })
  const handleComposerSubmit = useCallback(() => {
    sendRef.current(input)
  }, [input])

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

  // 切文件：先中断 in-flight 流（D-1/D-6 安全语义原样保留——旧文件的生成绝不
  // 落到新文件画布、busy 不锁死），然后走方案 C 会话恢复：会话是一等实体、
  // 锚定文件，优先恢复该文件最近活跃会话（服务端为真源，N-1/N-2），无历史才
  // 保持全新会话。恢复只回放聊天，绝不写画布（画布真源 = 文件当前源码）。
  useEffect(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setConvId(createUuidV4())
    setMessages([])
    setConvList([])
    setHistoryOpen(false)
    setComposerRefs((current) => current.filter((reference) => !isParadigmComposerReference(reference)))
    setActiveParadigmReferences([])
    setResolvedReferences([])
    setPanelBusy(false)
    const nodeId = node?.id
    const dsId = diagramSetIdForDrawAgent(node)
    if (!nodeId || !dsId) return
    let alive = true
    ;(async () => {
      try {
        const heads = await listDrawConversations(dsId, 20)
        if (!alive || nodeIdRef.current !== nodeId || abortRef.current) return
        setConvList(heads)
        const cached = lastConvByNode.get(nodeId)
        // 缓存指向的会话在服务端无头行（/clear 或新会话后未发言）= 用户刻意的
        // 空白会话，不回退到旧会话。
        if (cached && !heads.some((h) => h.id === cached)) return
        const target = cached ?? heads[0]?.id
        if (!target) return
        const { messages: rows, resolved_references: restoredReferences } = await getDrawConversation(target)
        if (!alive || nodeIdRef.current !== nodeId || abortRef.current) return
        const projected = projectConversationMessages(rows)
        if (!projected.length) return
        setConvId(target)
        lastConvByNode.set(nodeId, target)
        setMessages(projected)
        setResolvedReferences(restoredReferences ?? [])
      } catch {
        /* 读取失败静默降级为全新会话——绝不阻塞面板可用性 */
      }
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node?.id])

  // 卸载时中断 in-flight 流。
  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      abortRef.current = null
    }
  }, [])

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
    const paradigmReferences = serializeParadigmReferences(composerRefs)
    const attachedAnnotations = annotations
    const drawioHasUnresolvedAnnotations =
      engine === 'drawio' && attachedAnnotations.length > 0 && attachedAnnotations.every((a) => (a.targets?.length ?? 0) === 0)
    if (drawioHasUnresolvedAnnotations) {
      setMessages((m) => [
        ...m,
        { role: 'user', text: instruction || '(Edit from canvas annotations)' },
        { role: 'assistant', text: 'No node was captured. Select a node directly or draw the region again.' },
      ])
      setInput('')
      return
    }
    setActiveParadigmReferences(composerRefs.filter(isParadigmComposerReference))
    setResolvedReferences([])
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
      ? '\n\n[References]\n' + references.map((r) => `### ${r.name}\n${r.content}`).join('\n\n')
      : ''
    let message = instruction
    if (annLines.length) message = (instruction ? instruction + '\n\n' : '') + 'For the selected canvas regions:\n' + annLines.join('\n')
    message += refBlock
    // 状态注入：AI 对渲染态不再盲飞——本地引擎对当前画布源码现场校验（零成本），
    // 服务端引擎（d2/plantuml）用最近一次 final 校验缓存；空画布不注入。
    const statusCheck =
      isLocallyValidatable(engine) && source.trim()
        ? await validateRenderable(engine, source)
        : lastRenderCheckRef.current?.engine === engine
          ? lastRenderCheckRef.current.check
          : null
    message += renderStatusBlock(engine, statusCheck)
    setMessages((m) => [
      ...m,
      { role: 'user', text: instruction || '(Edit from canvas annotations)' },
      { role: 'assistant', text: '', streaming: true, thoughts: [] },
    ])
    setInput('')
    setPanelBusy(true)
    // 本次任务与发起时的文件绑定：controller 供切文件/卸载中断；canWrite 拦截
    // 迟到写入——文件切走后，旧任务的任何画布写都丢弃（D-1 跨文件污染）。
    const taskNodeId = node.id
    // 发送即认领：本文件最近活跃会话指向当前 convId（切走再切回可恢复，N-2）。
    lastConvByNode.set(taskNodeId, convId)
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    const canWrite = () => nodeIdRef.current === taskNodeId
    let assistantText = ''
    const thoughts: string[] = []
    let srcBuf = ''
    let appliedSource = false
    let images: DrawAgentImage[] | undefined
    const applyStreamSource = (nextSource: string): boolean => {
      if (!canWrite()) return false
      const snapshot = renderableStreamingSnapshot(engine, nextSource)
      if (snapshot == null) return false
      onStreamSource(snapshot)
      return true
    }
    const applyFinalSource = (nextSource: string) => {
      if (!canWrite()) return
      const snapshot = renderableStreamingSnapshot(engine, nextSource)
      if ((engine === 'drawio' || engine === 'excalidraw') && snapshot == null) {
        throw new Error(`${engine === 'drawio' ? 'Draw.io' : 'Excalidraw'} output is not complete renderable source yet.`)
      }
      const finalSource = snapshot ?? nextSource
      if (engine === 'drawio' && finalSource.trim() && !isDrawioMxXml(finalSource)) {
        throw new Error('Refusing to write Draw.io content that is not mxXML.')
      }
      onApplyEdit(finalSource)
      appliedSource = true
    }
    try {
      if (engine === 'excalidraw' && attachedAnnotations.length > 0 && visionAvailable) {
        if (!exportAnnotatedImage) {
          throw new Error('Cannot export the canvas image because the exporter is not ready yet. Try again shortly.')
        }
        const image = await exportAnnotatedImage(attachedAnnotations)
        if (!image?.data_base64) {
          throw new Error('Cannot export the canvas image. Try again shortly.')
        }
        images = [image]
      }
      // 自愈循环（行动-反馈闭环）：final 产物过引擎级渲染校验，失败把错误作为
      // 环境反馈自动喂回修复（≤MAX_RENDER_RETRIES 轮），全败才以失败态呈现——
      // 杜绝「画布崩了仍宣称已更新」的盲飞。
      let currentMessage = message
      let currentAnnotations = apiAnnotations.length ? apiAnnotations : undefined
      let currentImages = images
      let currentSource = source
      let anyApplied = false
      for (let attempt = 0; attempt <= MAX_RENDER_RETRIES; attempt++) {
        if (attempt > 0) {
          assistantText = ''
          thoughts.length = 0
          srcBuf = ''
          appliedSource = false
          setMessages((m) => [...m, { role: 'assistant', text: '', streaming: true, thoughts: [], autoRetry: attempt }])
        }
        await streamDrawAgent(
          {
            engine,
            source: currentSource,
            message: currentMessage,
            images: currentImages,
            annotations: currentAnnotations,
            conversation_id: convId,
            diagram_set_id: diagramSetIdForDrawAgent(node),
            paradigm_references: paradigmReferences.length ? paradigmReferences : undefined,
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
            onReferencesResolved: (references) => {
              if (canWrite()) setResolvedReferences(references)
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
              assistantText += `${assistantText ? '\n\n' : ''}Warning: ${e.reason || e.message || 'Generation failed'}${e.hint ? '\nHint: ' + e.hint : ''}`
              updateLastAssistant({ text: assistantText })
            },
          },
          controller.signal,
        )
        let finalText = assistantText
        if (!appliedSource) {
          // Some turns answer with the source fenced in prose instead of source.* events.
          const ext = extractFencedSource(assistantText)
          if (ext) {
            srcBuf = ext.source
            applyFinalSource(ext.source)
            finalText = ext.rest || 'Canvas updated from the response.'
          }
        }
        const renderCheck = appliedSource && srcBuf.trim() ? await validateRenderable(engine, srcBuf) : null
        if (renderCheck) lastRenderCheckRef.current = { engine, check: renderCheck }
        updateLastAssistant({
          text: finalText || (appliedSource ? 'Canvas updated.' : '(No output)'),
          streaming: false,
          appliedDiagram: appliedSource,
          renderCheck: renderCheck ?? undefined,
        })
        anyApplied = anyApplied || appliedSource
        const renderFailed = renderCheck?.ok === false
        if (!renderFailed || attempt === MAX_RENDER_RETRIES || !canWrite()) break
        currentMessage = buildRenderRetryMessage(engine, renderCheck?.error || 'render validation failed')
        currentAnnotations = undefined
        currentImages = undefined
        currentSource = srcBuf
      }
      // 只在任务成功落画布后清标注：失败保留标注让用户直接重试（D-4）。
      if (anyApplied && canWrite()) onClearAnnotations()
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      const prefix = engine === 'excalidraw' && attachedAnnotations.length > 0 && visionAvailable && !images ? '' : 'Error: '
      updateLastAssistant({ text: `${prefix}${message}`, streaming: false })
    } finally {
      if (abortRef.current === controller) abortRef.current = null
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
      ? '\n\n[References for context]\n' + references.map((r) => `### ${r.name}\n${r.content}`).join('\n\n')
      : ''
    let goal = instruction
    if (annComments.length) goal = (goal ? goal + '\n' : '') + annComments.map((c) => `- ${c}`).join('\n')
    goal += refBlock

    setMessages((m) => [...m, { role: 'user', text: instruction || '(Edit from annotations)' }])
    setInput('')

    if (!backendUp) {
      setMessages((m) => [...m, { role: 'assistant', text: 'The backend edit service is not available, so a proposal cannot be generated.' }])
      return
    }

    setActiveParadigmReferences(composerRefs.filter(isParadigmComposerReference))
    setResolvedReferences([])
    setPanelBusy(true)
    // doc 管线是单发 POST（不可中断），但迟到的 proposal 卡片绝不能落进
    // 切换后新文件的会话（它引用的是旧文档，误 apply 即错文覆盖，D-1 同族）。
    const taskNodeId = node.id
    const canWrite = () => nodeIdRef.current === taskNodeId
    try {
      await onFlushSave()
      const plan = await createDocPlan({
        targetDocumentId: docId,
        goal,
        operationIntent: selectionAnchor ? 'replace_range' : 'rewrite_document',
        selectionAnchor,
        paradigmReferences: serializeParadigmReferences(composerRefs),
      })
      const generation = await generateDocPlan(plan.id)
      if (!canWrite()) return
      const proposal = generation.proposal
      setResolvedReferences(generation.resolved_references ?? [])
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          text: proposal.summary || 'A change proposal is ready. Review the diff before applying it.',
          proposalId: proposal.id,
          editedSource: proposal.preview_markdown,
          diffOriginal: baseline,
        },
      ])
      // 成功产出提案才清标注；失败保留，用户可直接重试（D-4）。
      onClearAnnotations()
    } catch (e) {
      if (canWrite()) setMessages((m) => [...m, { role: 'assistant', text: 'Error: ' + (e instanceof Error ? e.message : String(e)) }])
    } finally {
      setPanelBusy(false)
    }
  }

  // 转图表: generate a mermaid diagram from the current document and spawn it as a new file.
  // 仅 markdown 文档可用：图类文件（尤其 drawio/excalidraw）再「转 mermaid」是
  // 引擎错配（ST 用例 C-QA-2 抓的硬编码缺陷），入口按钮同步隐藏。
  async function convertToDiagram() {
    if (!node || busy) return
    if (familyOf(fileTypeOf(node)) !== 'markdown') return
    if (!backendUp) {
      setMessages((m) => [...m, { role: 'assistant', text: 'The backend edit endpoint is not available, so diagram generation is unavailable.' }])
      return
    }
    const engine: FileType = 'mermaid'
    const bundle = buildCaptureBundle(engine, '', [], engine)
    const instr = `Create a ${engine} diagram that expresses the structure or flow of "${node.name}". Output only diagram source, with no explanation.\n\n${source}`
    setMessages((m) => [...m, { role: 'user', text: 'Diagram -> mermaid' }])
    setPanelBusy(true)
    try {
      setMessages((m) => [...m, { role: 'assistant', text: 'Generating a mermaid diagram...', streaming: true, thoughts: [] }])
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
          updateLastAssistant({ text: `Generating a mermaid diagram...\n\n${accumulated.slice(-800)}`, streaming: true })
        },
        onSourceFinal: (source) => {
          if (source) streamedSource = source
        },
        onError: (error) => {
          updateLastAssistant({ text: 'Error: ' + (error.message || error.reason || 'Generation failed'), streaming: false })
        },
      })
      const finalSource = r.editedSource || streamedSource
      if (finalSource && finalSource.trim()) {
        await onSpawnDiagram(`${node.name} diagram`, engine, finalSource)
        updateLastAssistant({ text: `Generated a mermaid diagram and opened the new file "${node.name} diagram".`, streaming: false })
      } else {
        updateLastAssistant({ text: r.rationale || 'Could not generate a diagram.', streaming: false })
      }
    } catch (e) {
      updateLastAssistant({ text: 'Error: ' + (e instanceof Error ? e.message : String(e)), streaming: false })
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
        setMessages((m) => [...m, { role: 'assistant', text: 'Apply failed: ' + (e instanceof Error ? e.message : String(e)) }])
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

  // —— 会话切换器（方案 C：一文件多会话，历史可切回）——
  async function openHistory() {
    const next = !historyOpen
    setHistoryOpen(next)
    if (next && node) {
      const dsId = diagramSetIdForDrawAgent(node)
      if (!dsId) return
      try {
        setConvList(await listDrawConversations(dsId, 20))
      } catch {
        /* 列表刷新失败保留旧列表 */
      }
    }
  }

  async function switchConversation(target: string) {
    if (!node || busy || target === convId) {
      setHistoryOpen(false)
      return
    }
    const nodeId = node.id
    try {
      const { messages: rows, resolved_references: restoredReferences } = await getDrawConversation(target)
      if (nodeIdRef.current !== nodeId) return
      setConvId(target)
      lastConvByNode.set(nodeId, target)
      setMessages(projectConversationMessages(rows))
      setActiveParadigmReferences([])
      setResolvedReferences(restoredReferences ?? [])
      setHistoryOpen(false)
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', text: 'Error: ' + (e instanceof Error ? e.message : String(e)) }])
    }
  }

  function startNewConversation() {
    if (busy) return
    const fresh = createUuidV4()
    setConvId(fresh)
    setMessages([])
    setActiveParadigmReferences([])
    setResolvedReferences([])
    if (node?.id) lastConvByNode.set(node.id, fresh)
    setHistoryOpen(false)
  }

  async function removeConversation(id: string) {
    try {
      await deleteDrawConversation(id)
      setConvList((l) => l.filter((c) => c.id !== id))
      if (id === convId && !busy) {
        const fresh = createUuidV4()
        setConvId(fresh)
        setMessages([])
        setActiveParadigmReferences([])
        setResolvedReferences([])
        if (node?.id) lastConvByNode.set(node.id, fresh)
      }
    } catch {
      /* 删除失败静默；列表保持原样 */
    }
  }

  const currentFamily = node ? familyOf(fileTypeOf(node)) : 'markdown'
  const showNoVisionNotice = currentFamily === 'visual' && annotations.length > 0 && !visionAvailable
  const conversationCapable = !!node && currentFamily !== 'markdown' && !!diagramSetIdForDrawAgent(node)

  // task 202607050629：项目空间文件无 document/diagram_set id，doc-creation 与
  // draw-agent 两条创作链路都挂不上——面板降级为说明，不给可发送的假入口。
  if (node?.spacePath) {
    return (
      <section className="flex h-full min-h-0 w-[360px] flex-none flex-col border-l border-gray-100 dark:border-gray-800">
        <div className="flex flex-none items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
          <span className="text-emerald-500">✦</span>
          <span className="text-[13px] font-semibold">{zh ? 'AI 助手' : 'AI Assistant'}</span>
          {onCollapse && (
            <button
              onClick={onCollapse}
              aria-expanded={true}
              aria-controls="studio-ai-pane"
              aria-label={t('studio.shell.collapseAi')}
              className="ml-auto rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              title={t('studio.shell.collapseAi')}
            >
              <ChevronsRight size={14} />
            </button>
          )}
        </div>
        <div className="px-4 py-4">
          <div className="rounded-xl bg-gray-50 p-3 text-[13px] leading-relaxed text-gray-600 dark:bg-gray-900 dark:text-gray-300" data-testid="ai-space-notice">
            {zh ? (
                <>当前打开的是<strong>项目空间</strong>文件，可直接手动编辑并自动保存回该项目的 Space。AI 创作改写链路（文档规划 / 画图 Agent）目前仅支持「我的空间」的文档与图表；如需 AI 协作，可在项目 Space 页把文件 promote 到我的空间后再操作。</>
            ) : (
                <>This is a <strong>project space</strong> file — edit it directly and changes save back to the project. AI co-creation (doc planning / draw agent) currently supports My-space documents and diagrams only; promote the file to My space first if you need AI help.</>
            )}
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="flex h-full min-h-0 w-[360px] flex-none flex-col border-l border-gray-100 dark:border-gray-800">
      <div className="flex flex-none items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
        <span className="text-emerald-500">✦</span>
        <span className="text-[13px] font-semibold">{zh ? 'AI 助手' : 'AI Assistant'}</span>
        <span className="ml-auto flex items-center gap-2 text-[11px]">
          {showNoVisionNotice && (
            <span
              className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
              title={NO_VISION_NOTICE}
            >
              {zh ? '视觉未开' : 'Vision off'}
            </span>
          )}
          <span className="flex items-center gap-1.5 text-gray-400">
            <span className={`h-1.5 w-1.5 rounded-full ${backendUp ? 'bg-emerald-500' : 'bg-gray-300'}`} />
            {backendUp ? (zh ? '在线' : 'Online') : zh ? '离线' : 'Offline'}
          </span>
          {conversationCapable && (
            <span className="relative">
              <button
                data-testid="conv-history-btn"
                onClick={openHistory}
                className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                title={zh ? '会话历史' : 'Conversation history'}
              >
                <History size={14} />
              </button>
              {historyOpen && (
                <>
                  <span className="fixed inset-0 z-20" onClick={() => setHistoryOpen(false)} />
                  <span
                    data-testid="conv-history-panel"
                    className="absolute right-0 top-7 z-30 block w-64 rounded-xl border border-gray-200 bg-white p-1.5 text-left shadow-lg dark:border-gray-700 dark:bg-gray-900"
                  >
                    <button
                      data-testid="conv-new-btn"
                      onClick={startNewConversation}
                      className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12px] text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"
                    >
                      <Plus size={12} />
                      {zh ? '新会话' : 'New conversation'}
                    </button>
                    <span className="block max-h-64 overflow-y-auto">
                      {convList.length === 0 && (
                        <span className="block px-2 py-2 text-[11px] font-normal text-gray-400">
                          {zh ? '此文件暂无历史会话' : 'No conversation history for this file'}
                        </span>
                      )}
                      {convList.map((c) => (
                        <span
                          key={c.id}
                          data-testid="conv-history-item"
                          data-conv-id={c.id}
                          data-active={c.id === convId ? 'true' : 'false'}
                          className={`group flex items-center gap-1.5 rounded-lg px-2 py-1.5 ${c.id === convId ? 'bg-emerald-50 dark:bg-emerald-950/30' : 'hover:bg-gray-50 dark:hover:bg-gray-800'}`}
                        >
                          <button onClick={() => switchConversation(c.id)} className="min-w-0 flex-1 text-left">
                            <span className="block truncate text-[12px] font-normal text-gray-700 dark:text-gray-200">
                              {c.title || (zh ? '未命名会话' : 'Untitled')}
                            </span>
                            <span className="block text-[10px] font-normal text-gray-400">
                              {formatConvTime(c.last_message_at || c.created_at, zh)}
                            </span>
                          </button>
                          <button
                            onClick={() => removeConversation(c.id)}
                            className="hidden flex-none rounded p-0.5 text-gray-400 hover:text-rose-500 group-hover:block"
                            title={zh ? '删除会话' : 'Delete conversation'}
                          >
                            <Trash2 size={12} />
                          </button>
                        </span>
                      ))}
                    </span>
                  </span>
                </>
              )}
            </span>
          )}
          {onCollapse && (
            <button
              onClick={onCollapse}
              aria-expanded={true}
              aria-controls="studio-ai-pane"
              aria-label={t('studio.shell.collapseAi')}
              className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              title={t('studio.shell.collapseAi')}
            >
              <ChevronsRight size={14} />
            </button>
          )}
        </span>
      </div>

      <ResolvedReferencesIndicator
        active={busy}
        selectedReferences={activeParadigmReferences}
        resolvedReferences={resolvedReferences}
        className="mx-3 my-2 max-w-[calc(100%_-_1.5rem)] self-start"
      />

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 text-[13px]">
        {messages.length === 0 && (
          <div className="rounded-xl bg-gray-50 p-3 leading-relaxed text-gray-600 dark:bg-gray-900 dark:text-gray-300">
            {zh ? '你好，我是你的创作助手。选中元素、在画布上圈选区域或附加上下文，我来帮你做聚焦修改。' : 'Hi, I am your creative assistant. Select an element, mark a region on the canvas, or attach context, and I will help make a focused edit.'}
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
              {m.text || (m.streaming ? (zh ? '处理中...' : 'Working...') : '')}
              {m.role === 'user' && m.attached && m.attached.length > 0 && (
                <div className="mt-1 text-[10px] text-blue-100">
                  {zh ? `已附 ${m.attached.length} 个圈选 · ${m.sourceChars ?? 0} 字符源码` : `Attached ${m.attached.length} selections · ${m.sourceChars ?? 0} source characters`}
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
            {m.role === 'assistant' && m.autoRetry != null && (
              <div className="mb-1 text-[11px] text-amber-600 dark:text-amber-400">
                {zh ? `渲染校验失败，自动修复中 (${m.autoRetry}/${MAX_RENDER_RETRIES})` : `Render check failed — auto-fixing (${m.autoRetry}/${MAX_RENDER_RETRIES})`}
              </div>
            )}
            {/* 诚实宣称：产物落画布 ≠ 渲染成功——校验失败时绝不显示绿色「已更新画布」。 */}
            {m.role === 'assistant' && m.appliedDiagram && m.renderCheck?.ok !== false && (
              <div className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400" data-testid="canvas-updated-ok">
                {zh ? '已更新画布' : 'Updated canvas'}
                {m.renderCheck?.ok === true && <span className="ml-1 text-emerald-500/80">{zh ? '· 渲染校验通过' : '· render check passed'}</span>}
              </div>
            )}
            {m.role === 'assistant' && m.appliedDiagram && m.renderCheck?.ok === false && (
              <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400" data-testid="canvas-updated-failed">
                {zh ? '已写入画布，但渲染校验未通过：' : 'Written to canvas, but render check failed: '}
                <span className="font-mono">{(m.renderCheck.error || '').slice(0, 160)}</span>
              </div>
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
                    {zh ? '应用' : 'Apply'}
                  </button>
                  <button
                    onClick={() => ignore(i, m)}
                    className="rounded-lg px-3 py-1 text-[12px] text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    {zh ? '忽略' : 'Ignore'}
                  </button>
                </div>
              </div>
            )}
            {m.role === 'assistant' && m.applied && (
              <div className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">{zh ? '已应用到画布' : 'Applied to canvas'}</div>
            )}
          </div>
        ))}
        {busy && <div className="text-[12px] text-gray-400">{zh ? '思考中...' : 'Thinking...'}</div>}
      </div>

      {references.length > 0 && (
        <div className="flex-none space-y-1.5 border-t border-gray-100 px-4 py-2 dark:border-gray-800">
          <div className="text-[11px] font-medium text-gray-400">{zh ? '上下文引用' : 'Context references'} · {references.length}</div>
          {references.map((r) => (
            <div
              key={r.id}
              data-testid="studio-reference-chip"
              className="group flex items-center gap-2 rounded-lg border border-gray-200 px-2.5 py-1 dark:border-gray-800"
            >
              <AtSign size={12} className="flex-none text-blue-500" />
              <span className="flex-1 truncate text-[12px] text-gray-600 dark:text-gray-300">{r.name}</span>
              <button
                onClick={() => onRemoveReference(r.id)}
                className="hidden flex-none text-gray-400 hover:text-rose-500 group-hover:block"
                title="Remove"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {annotations.length > 0 && (
        <div className="flex-none space-y-1.5 border-t border-gray-100 px-4 py-2 dark:border-gray-800">
          <div className="text-[11px] font-medium text-gray-400">{zh ? '已附圈选' : 'Attached selections'} · {annotations.length}</div>
          {annotations.map((a) => (
            <div
              key={a.id}
              className="group flex items-start gap-2 rounded-lg border border-gray-200 px-2.5 py-1.5 dark:border-gray-800"
            >
              <span className="mt-0.5 flex-none rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                {markKindLabel(a.mark)}
              </span>
              <span className="flex-1 text-[12px] leading-relaxed text-gray-600 dark:text-gray-300">
                {a.comment || (zh ? '（无备注）' : '(No comment)')}
              </span>
              <button
                onClick={() => onRemoveAnnotation(a.id)}
                className="hidden flex-none text-gray-400 hover:text-rose-500 group-hover:block"
                title="Remove"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex-none border-t border-gray-100 p-3 dark:border-gray-800">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {QUICK.filter((q) => q.en !== 'Diagram' || currentFamily === 'markdown').map((q) => (
            <button
              key={q.en}
              onClick={() => (q.en === 'Diagram' ? convertToDiagram() : send(zh ? q.zh : q.en))}
              disabled={!node || busy}
              className="rounded-full border border-gray-200 px-2.5 py-1 text-[11px] text-gray-600 hover:border-blue-300 hover:text-blue-600 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300"
            >
              {zh ? q.zh : q.en}
            </button>
          ))}
        </div>
        <div className="rounded-xl border border-gray-200 p-2 dark:border-gray-800">
          <Composer
            registry={studioRegistry}
            value={input}
            references={composerRefs}
            command={composerCommand}
            onChange={setInput}
            onReferencesChange={setComposerRefs}
            onCommandChange={setComposerCommand}
            onSubmit={handleComposerSubmit}
            disabled={!node || busy}
            placeholder={node ? (zh ? '描述你想要的修改... 输入 @ 引用资源 / 调用命令' : 'Describe the edit... Type @ to reference, / for commands') : zh ? '先选择一个文件再开始创作...' : 'Select a file to start creating...'}
            variant="compact"
          />
          <div className="mt-1 flex justify-end">
            <button
              onClick={handleComposerSubmit}
              disabled={!node || busy}
              className="flex-none rounded-lg bg-blue-600 px-2.5 py-1.5 text-white disabled:opacity-40"
              title={zh ? '发送' : 'Send'}
              aria-label={zh ? '发送' : 'Send'}
            >
              ↑
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
