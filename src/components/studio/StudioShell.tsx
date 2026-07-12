'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronsLeft, ChevronsRight } from 'lucide-react'

import { getStudioStore } from '@/lib/studio/getStore'
import { PERSONAL_SCOPE, scopeKey, type StudioScope } from '@/lib/studio/scope'
import { SpaceStudioStore } from '@/lib/studio/spaceStore'
import type { StudioNode, FileType } from '@/lib/studio/store'
import { uniqueSiblingName } from '@/lib/studio/tree'
import type { CanvasAnnotation } from '@/lib/studio/annotations'
import { fetchStudioVisionCapability, type StudioVisionCapability } from '@/lib/studio/capabilities'
import type { VisualImageExporter } from '@/lib/studio/annotatedImage'
import type { ContentCommitMeta, ContentOrigin, SaveState } from '@/lib/studio/contentCommit'
import {
  selectionRefId,
  selectionRefLabel,
  type SourceSelectionPayload,
  type SourceSelectionProvider,
} from '@/lib/studio/sourceSelection'
import { useI18n } from '@/lib/i18n'
import FileTree from './FileTree'
import CanvasPane from './CanvasPane'
import AiPanel, { type ChatReference } from './AiPanel'
import CommandPalette from './CommandPalette'
import SpaceSwitcher from './SpaceSwitcher'

/* The Studio shell: the 3-pane creation workbench — Workspace tree │ type-aware Canvas │
   AI panel. Owns the selected file's content (single source of truth, so the AI Capture
   bundle sees live source) and the chat references ("add to chat").
   task 202607050629：壳层升级为「统一壳」——通过 scope 在「我的空间」与任意 codeset
   的「项目空间」之间切换（getStudioStore(scope) 工厂选实现）；/studio 路由支持
   ?space=<projectId>&path=<path> / ?doc=<nodeId> 深链；readOnly 模式供 codeset Space
   页复用同一壳（查看 + 上传/删除，创作修改路由回 Studio）。 */

export type StudioShellProps = {
  /** 初始 scope（默认个人空间）。 */
  initialScope?: StudioScope
  /** 钉死 scope：隐藏切换器（codeset Space 页用）。 */
  lockScope?: boolean
  /** 只读模式：树上无新建/重命名/移动，画布只可查看。 */
  readOnly?: boolean
  /** 只读模式下的例外能力（Space 页：上传/删除仍开放）。 */
  allowDelete?: boolean
  allowUpload?: boolean
  /** 只读模式下点「编辑」（Space 页跳 Studio）。 */
  onRequestEdit?: (node: StudioNode, scope: StudioScope) => void
  /** 隐藏右侧 AI 面板（Space 页有 Cody 侧栏，创作 AI 归 Studio）。 */
  hideAi?: boolean
  /** /studio 路由启用 URL 深链读写。 */
  enableDeepLink?: boolean
  /** 选中叶子变化回调（Space 页借此向 Cody 注入 space_file 页面上下文）。 */
  onSelectedNodeChange?: (node: StudioNode | null) => void
}

export default function StudioShell({
  initialScope,
  lockScope = false,
  readOnly = false,
  allowDelete,
  allowUpload = false,
  onRequestEdit,
  hideAi = false,
  enableDeepLink = false,
  onSelectedNodeChange,
}: StudioShellProps = {}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { locale } = useI18n()
  const zh = locale === 'zh'

  const [scope, setScope] = useState<StudioScope>(() => {
    if (initialScope) return initialScope
    if (enableDeepLink) {
      const space = searchParams.get('space')
      if (space) return { kind: 'codeset', projectId: space }
    }
    return PERSONAL_SCOPE
  })
  const currentScopeKey = scopeKey(scope)
  const store = useMemo(() => getStudioStore(scope), [currentScopeKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const [nodes, setNodes] = useState<StudioNode[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [annotations, setAnnotations] = useState<CanvasAnnotation[]>([])
  const [references, setReferences] = useState<ChatReference[]>([])
  const [content, setContent] = useState('')
  const [contentMeta, setContentMeta] = useState<ContentCommitMeta>({ origin: 'external', revision: 0 })
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [visionCapability, setVisionCapability] = useState<StudioVisionCapability>({ available: false })
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [assetsCollapsed, setAssetsCollapsed] = useState(false)
  const [aiCollapsed, setAiCollapsed] = useState(false)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const streamSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const commitRevision = useRef(0)
  const selectedLeafRef = useRef<StudioNode | null>(null)
  const contentRef = useRef('')
  const visualExporterRef = useRef<VisualImageExporter | null>(null)
  // 深链中的待定位目标（树加载完成后消费一次）。
  const pendingSelectRef = useRef<string | null>(
    enableDeepLink ? searchParams.get('path') || searchParams.get('doc') : null,
  )

  const refresh = useCallback(async () => {
    const t = await store.tree()
    setNodes(t)
    return t
  }, [store])

  // scope 切换（含首载）：清态 → 重拉树 → 消费深链定位。
  useEffect(() => {
    let alive = true
    setNodes([])
    setSelectedId(null)
    setReferences([])
    setAnnotations([])
    setLoading(true)
    refresh()
      .then((t) => {
        if (!alive) return
        const pending = pendingSelectRef.current
        if (pending && t.some((n) => n.id === pending)) {
          setSelectedId(pending)
        }
        pendingSelectRef.current = null
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentScopeKey])

  // 深链写回：scope / 选中文件同步进 URL（仅 /studio 路由）。
  useEffect(() => {
    if (!enableDeepLink) return
    const params = new URLSearchParams()
    if (scope.kind === 'codeset') {
      params.set('space', scope.projectId)
      if (selectedId) params.set('path', selectedId)
    } else if (selectedId) {
      params.set('doc', selectedId)
    }
    const next = params.toString()
    const current = searchParams.toString()
    if (next !== current) {
      router.replace(next ? `/studio?${next}` : '/studio', { scroll: false })
    }
  }, [enableDeepLink, scope, selectedId, router, searchParams])

  useEffect(() => {
    let alive = true
    fetchStudioVisionCapability()
      .then((c) => {
        if (alive) setVisionCapability(c)
      })
      .catch(() => {
        if (alive) setVisionCapability({ available: false })
      })
    return () => {
      alive = false
    }
  }, [])

  const selected = useMemo(() => nodes.find((n) => n.id === selectedId) ?? null, [nodes, selectedId])
  const selectedLeaf = selected && selected.kind !== 'folder' ? selected : null
  const leafId = selectedLeaf?.id ?? null
  selectedLeafRef.current = selectedLeaf
  contentRef.current = content

  useEffect(() => {
    onSelectedNodeChange?.(selectedLeaf)
  }, [selectedLeaf, onSelectedNodeChange])

  const clearSaveTimer = useCallback(() => {
    if (!saveTimer.current) return
    clearTimeout(saveTimer.current)
    saveTimer.current = null
  }, [])

  const clearStreamSaveTimer = useCallback(() => {
    if (!streamSaveTimer.current) return
    clearTimeout(streamSaveTimer.current)
    streamSaveTimer.current = null
  }, [])

  const persistContent = useCallback(
    async (leaf: StudioNode, nextContent: string) => {
      setSaveState('saving')
      try {
        await store.saveContent(leaf, nextContent)
        if (selectedLeafRef.current?.id === leaf.id && contentRef.current === nextContent) {
          setSaveState('saved')
        }
      } catch (error) {
        if (selectedLeafRef.current?.id === leaf.id && contentRef.current === nextContent) {
          setSaveState('error')
        }
        throw error
      }
    },
    [store],
  )

  const commit = useCallback(
    (nextContent: string, origin: ContentOrigin) => {
      contentRef.current = nextContent
      setContent(nextContent)
      commitRevision.current += 1
      setContentMeta({ origin, revision: commitRevision.current })

      const leaf = selectedLeafRef.current
      if (!leaf || origin === 'external' || readOnly) {
        clearStreamSaveTimer()
        return
      }

      clearSaveTimer()
      if (origin !== 'ai-stream') clearStreamSaveTimer()
      if (origin === 'user') {
        setSaveState('saving')
        saveTimer.current = setTimeout(() => {
          saveTimer.current = null
          persistContent(leaf, nextContent).catch(() => {})
        }, 800)
        return
      }

      if (origin === 'ai-stream') {
        // 流式片段只上画布、不落库：dsl 引擎的 streaming snapshot 就是截断的
        // 部分文本，3s 定时持久化会把半截 mermaid/d2 写进库（断流即坏数据，
        // ST 用例 D-3）。持久化只发生在 ai-final（下方直落路径）。
        setSaveState('saving')
        return
      }

      persistContent(leaf, nextContent).catch(() => {})
    },
    [clearSaveTimer, clearStreamSaveTimer, persistContent, readOnly],
  )

  // Load the selected file's content — the edit target shared with the AI Capture bundle.
  useEffect(() => {
    setSaveState('idle')
    // 切文件先同步清空内容：编辑器按 node.id 重挂载，但 content 是异步加载的——
    // 不清空则新编辑器实例带着上一个文件的内容挂载（excalidraw 场景残留 →
    // 自动保存把旧图写进新文件，D-7 数据污染）。external 不触发持久化。
    commit('', 'external')
    if (!selectedLeaf) return
    let alive = true
    store.getContent(selectedLeaf).then((c) => {
      if (alive) commit(c, 'external')
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leafId, store])

  const onContentChange = useCallback((v: string) => commit(v, 'user'), [commit])
  const onStreamSource = useCallback((v: string) => commit(v, 'ai-stream'), [commit])
  const applyEdit = useCallback((editedSource: string) => commit(editedSource, 'ai-final'), [commit])

  function saveNow() {
    const leaf = selectedLeafRef.current
    if (!leaf || readOnly) return
    clearSaveTimer()
    clearStreamSaveTimer()
    persistContent(leaf, contentRef.current).catch(() => {})
  }

  // Await a flush of the current content (used before an AI plan so the backend sees it).
  async function flushSave() {
    const leaf = selectedLeafRef.current
    if (!leaf || readOnly) return
    clearSaveTimer()
    clearStreamSaveTimer()
    await persistContent(leaf, contentRef.current)
  }

  // 转图表: AI generated a diagram of another type → spawn it as a new node and open it.
  async function spawnDiagram(name: string, engine: FileType, diagramSource: string) {
    const n = await store.createDraft(null, engine, uniqueSiblingName(nodes, null, name))
    await store.saveContent(n, diagramSource)
    await refresh()
    setSelectedId(n.id)
  }

  const annForNode = annotations.filter((a) => a.nodeId === (leafId ?? ''))
  const addAnnotation = useCallback((a: CanvasAnnotation) => setAnnotations((s) => [...s, a]), [])
  const removeAnnotation = useCallback((id: string) => setAnnotations((s) => s.filter((x) => x.id !== id)), [])
  const clearAnnotations = useCallback(() => {
    setAnnotations((s) => s.filter((a) => a.nodeId !== (leafId ?? '')))
  }, [leafId])
  const setVisualExporter = useCallback((exporter: VisualImageExporter | null) => {
    visualExporterRef.current = exporter
  }, [])
  const exportAnnotatedImage = useCallback<VisualImageExporter>(async (items) => {
    return visualExporterRef.current ? visualExporterRef.current(items) : null
  }, [])

  // "Add to chat": snapshot a file's content as a reference the AI uses as context.
  const addReference = useCallback(
    async (node: StudioNode) => {
      if (node.kind === 'folder') return
      const refContent = await store.getContent(node)
      setReferences((cur) =>
        cur.some((r) => r.id === node.id) ? cur : [...cur, { id: node.id, name: node.name, content: refContent }],
      )
    },
    [store],
  )
  const removeReference = useCallback((id: string) => setReferences((s) => s.filter((r) => r.id !== id)), [])

  // 选区级 "add to chat"（Cursor 式）：源码/Live/阅读视图选中的文本片段作为引用，
  // 名字带文件+行号（`profile.md · L12-L24`）。内容由 CanvasPane 的探针解析。
  const addSelectionReference = useCallback(
    (sel: SourceSelectionPayload) => {
      const leaf = selectedLeafRef.current
      if (!leaf || !sel.text.trim()) return
      const id = selectionRefId(leaf.id, sel)
      const name = selectionRefLabel(leaf.name, sel, zh)
      setReferences((cur) => (cur.some((r) => r.id === id) ? cur : [...cur, { id, name, content: sel.text }]))
    },
    [zh],
  )
  const selectionProviderRef = useRef<SourceSelectionProvider | null>(null)
  const setSelectionProvider = useCallback((provider: SourceSelectionProvider | null) => {
    selectionProviderRef.current = provider
  }, [])

  // ⌘L / Ctrl+L → Cursor 语义：画布里有活动选区就加选区引用，没有就加整个当前文件。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      } else if ((e.metaKey || e.ctrlKey) && (e.key === 'l' || e.key === 'L') && selectedLeaf && !hideAi) {
        e.preventDefault()
        const sel = selectionProviderRef.current?.() ?? null
        if (sel && sel.text.trim()) addSelectionReference(sel)
        else addReference(selectedLeaf)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedLeaf, addReference, addSelectionReference, hideAi])

  const onCreateDraft = useCallback(
    async (parentId: string | null, type: FileType) => {
      const def = type === 'markdown' ? (zh ? '未命名文档' : 'Untitled document') : zh ? `未命名 ${type}` : `Untitled ${type}`
      const n = await store.createDraft(parentId, type, uniqueSiblingName(nodes, parentId, def))
      await refresh()
      setSelectedId(n.id)
      return n
    },
    [nodes, refresh, store],
  )

  const onCreateFolder = useCallback(
    async (parentId: string | null) => {
      const n = await store.createFolder(parentId, uniqueSiblingName(nodes, parentId, zh ? '新建文件夹' : 'New folder'))
      await refresh()
      return n
    },
    [nodes, refresh, store],
  )

  const onRename = useCallback(
    async (id: string, name: string) => {
      const nm = name.trim()
      if (!nm) return
      const updated = await store.rename(id, nm)
      // space 模式下 id=路径，改名即改 id → 跟随更新选中态。
      if (updated && updated.id !== id && selectedId === id) setSelectedId(updated.id)
      await refresh()
    },
    [refresh, selectedId, store],
  )

  const onDelete = useCallback(
    async (id: string) => {
      await store.remove(id, true)
      if (selectedId === id) setSelectedId(null)
      setReferences((s) => s.filter((r) => r.id !== id))
      await refresh()
    },
    [refresh, selectedId, store],
  )

  const onMove = useCallback(
    async (id: string, newParentId: string | null) => {
      await store.move(id, newParentId)
      await refresh()
    },
    [refresh, store],
  )

  const onUpload = useCallback(
    async (parentId: string | null, file: File) => {
      if (store instanceof SpaceStudioStore) {
        await store.uploadFile(file, parentId)
        await refresh()
      }
    },
    [refresh, store],
  )

  const requestEdit = useCallback(() => {
    const leaf = selectedLeafRef.current
    if (leaf && onRequestEdit) onRequestEdit(leaf, scope)
  }, [onRequestEdit, scope])

  const showAi = !hideAi
  const canDelete = readOnly ? allowDelete === true : true

  return (
    <div
      data-testid="studio-shell"
      data-studio-scope={scope.kind}
      data-project-id={scope.kind === 'codeset' ? scope.projectId : undefined}
      className="flex min-h-0 flex-1 overflow-hidden"
    >
      <div className={`min-h-0 flex-none overflow-hidden transition-[width] duration-150 ${assetsCollapsed ? 'w-9' : 'w-[264px]'}`}>
        {assetsCollapsed ? (
          <section className="flex h-full min-h-0 flex-col items-center border-r border-gray-100 py-3 dark:border-gray-800">
            <button
              onClick={() => setAssetsCollapsed(false)}
              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              title={zh ? '展开资产栏' : 'Expand assets'}
            >
              <ChevronsRight size={16} />
            </button>
          </section>
        ) : (
          <FileTree
            nodes={nodes}
            loading={loading}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onCreateDraft={onCreateDraft}
            onCreateFolder={onCreateFolder}
            onRename={onRename}
            onDelete={onDelete}
            onMove={onMove}
            onAddReference={addReference}
            onCollapse={() => setAssetsCollapsed(true)}
            header={lockScope ? undefined : <SpaceSwitcher scope={scope} onChange={setScope} />}
            readOnly={readOnly}
            allowDelete={canDelete}
            onUpload={allowUpload ? onUpload : undefined}
            showReference={showAi}
          />
        )}
      </div>
      <CanvasPane
        node={selectedLeaf}
        value={content}
        commitMeta={contentMeta}
        onChange={onContentChange}
        annotations={annForNode}
        onCommitAnnotation={addAnnotation}
        annotationsProcessing={aiBusy}
        saveState={saveState}
        onSaveNow={saveNow}
        onVisualExporterChange={setVisualExporter}
        readOnly={readOnly}
        onRequestEdit={onRequestEdit ? requestEdit : undefined}
        onAddSelectionReference={showAi ? addSelectionReference : undefined}
        onSelectionProviderChange={showAi ? setSelectionProvider : undefined}
      />
      {showAi && (
        <div className={`min-h-0 flex-none overflow-hidden transition-[width] duration-150 ${aiCollapsed ? 'w-9' : 'w-[360px]'}`}>
          {aiCollapsed ? (
            <section className="flex h-full min-h-0 flex-col items-center border-l border-gray-100 py-3 dark:border-gray-800">
              <button
                onClick={() => setAiCollapsed(false)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                title={zh ? '展开 AI 助手' : 'Expand AI assistant'}
              >
                <ChevronsLeft size={16} />
              </button>
            </section>
          ) : (
            <AiPanel
              node={selectedLeaf}
              annotations={annForNode}
              onRemoveAnnotation={removeAnnotation}
              references={references}
              onRemoveReference={removeReference}
              source={content}
              onClearAnnotations={clearAnnotations}
              onApplyEdit={applyEdit}
              onSpawnDiagram={spawnDiagram}
              onStreamSource={onStreamSource}
              onFlushSave={flushSave}
              visionAvailable={visionCapability.available}
              exportAnnotatedImage={exportAnnotatedImage}
              onBusyChange={setAiBusy}
              onCollapse={() => setAiCollapsed(true)}
            />
          )}
        </div>
      )}
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} nodes={nodes} onSelect={setSelectedId} />
    </div>
  )
}
