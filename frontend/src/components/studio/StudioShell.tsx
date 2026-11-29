'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CircleHelp, FolderTree, MessageSquare, PenSquare, X } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { Group, Panel, Separator, type Layout, type PanelImperativeHandle } from 'react-resizable-panels'
import { toast } from 'sonner'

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
import { ResponsivePaneDrawer } from '@/components/hf/ResponsivePaneDrawer'
import { PaneRailChrome } from '@/components/hf/PaneRailChrome'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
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
   页复用同一壳（查看 + 上传/删除，创作修改路由回 Studio）。
   task 202607192147 T5-B（P27 壳结构）：lg 以下折叠为单栏画布 + 底部 tab bar
   （资产/画布/AI 经 T5-A ResponsivePaneDrawer 出入）；桌面三栏改用
   react-resizable-panels 可调宽并持久化（fail-open localStorage）。 */

/** 桌面栏宽布局的 localStorage key（task-specific）。hideAi 时布局只有两栏，
    用独立 key，避免三栏布局污染两栏结构（也不会凭空造出无效 AI panel 尺寸）。 */
export const STUDIO_SHELL_LAYOUT_KEY = 'cs:studio:shell-layout:v1'
export const STUDIO_SHELL_LAYOUT_KEY_NO_AI = 'cs:studio:shell-layout:v1:no-ai'

/** 读取持久化的桌面栏宽布局；localStorage 不可用 / 内容损坏时 fail-open 返回 undefined。 */
export function readStudioShellLayout(key: string): Layout | undefined {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return undefined
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
    return parsed as Layout
  } catch {
    return undefined
  }
}

/** 持久化桌面栏宽布局；localStorage 不可用（隐私模式/配额）时静默失败，不抛错。 */
export function writeStudioShellLayout(key: string, layout: Layout): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(layout))
  } catch {
    // fail-open：布局只是体验增强，丢了不阻塞任何功能
  }
}

/** <lg（1024px）为窄屏：单栏画布 + 底部 tab bar。jsdom 无 matchMedia 时按桌面处理。 */
function useNarrowViewport(): boolean {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(max-width: 1023px)')
    const update = () => setNarrow(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return narrow
}

export type StudioShellProps = {
  /** 初始 scope（默认个人空间）。 */
  initialScope?: StudioScope
  initialPath?: string | null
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
  /** T5-D：壳层工具扩展槽。桌面渲染在资产区 header 右侧，窄屏渲染在画布上方工具条；
      Space 页借此插入 Lexicon 触发器，不挤压树搜索与上传入口。 */
  toolbarActions?: ReactNode
}

export default function StudioShell({
  initialScope,
  initialPath,
  lockScope = false,
  readOnly = false,
  allowDelete,
  allowUpload = false,
  onRequestEdit,
  hideAi = false,
  enableDeepLink = false,
  onSelectedNodeChange,
  toolbarActions,
}: StudioShellProps = {}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { locale, t, list } = useI18n()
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
  const [helpOpen, setHelpOpen] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [assetsCollapsed, setAssetsCollapsed] = useState(false)
  const [aiCollapsed, setAiCollapsed] = useState(false)
  // 窄屏（<lg）底部 tab bar 当前打开的抽屉；null = 只看画布。
  const [mobilePane, setMobilePane] = useState<'assets' | 'ai' | null>(null)
  const narrowViewport = useNarrowViewport()
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const streamSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const commitRevision = useRef(0)
  const selectedLeafRef = useRef<StudioNode | null>(null)
  const contentRef = useRef('')
  // loadFailedRef：当前文件的内容**没能加载成功**。为 true 时一切写入被禁止——
  // 画布上的内容不代表磁盘上的真实内容，此时任何保存都是覆盖（评审 D6，见 commit 内注释）。
  // 用 ref 而非 state：commit 在 setTimeout 回调里读它，需要的是「此刻的真值」而不是
  // 闭包捕获的旧快照。
  const loadFailedRef = useRef(false)
  const visualExporterRef = useRef<VisualImageExporter | null>(null)
  // 深链中的待定位目标（树加载完成后消费一次）。
  const pendingSelectRef = useRef<string | null>(
    initialPath ?? (enableDeepLink ? searchParams.get('path') || searchParams.get('doc') : null),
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
      .then((tree) => {
        if (!alive) return
        const pending = pendingSelectRef.current
        if (pending) {
          if (tree.some((n) => n.id === pending)) {
            setSelectedId(pending)
          } else {
            // 深链目标在树里不存在（已移动/删除/链接过期）：明确告知，不静默落空。
            // pendingSelectRef 消费一次即清空——同一条失效深链只提示一次，不随 render 重复吐司。
            toast.error(t('studio.shell.deepLinkNotFound'))
          }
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

  // vision capability 只服务 AI 面板：hideAi（Space 页）时不打这次请求，直接保持 unavailable。
  useEffect(() => {
    if (hideAi) {
      setVisionCapability({ available: false })
      return
    }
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
  }, [hideAi])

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
      // —— 写入的唯一出口，也是数据销毁的最后一道闸门（评审 D6）。
      //
      // 全部 4 条写路径（autosave / ai-final / saveNow / flush）都汇到这里。闸门放在这
      // 一处，而不是在 4 个调用点各写一遍 if——「同一问题翻车就回共享组件做根本解，
      // 别在调用点逐个打补丁」。
      //
      // 内容没加载成功时，画布上的东西不代表磁盘上的真实内容，此刻任何写入都是**覆盖**。
      if (loadFailedRef.current) {
        console.warn('[studio] 内容加载失败，保存已被拒绝（防止覆盖真实内容）', { leafId: leaf.id })
        return
      }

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

      // —— 数据销毁防线（task 202607120521 / 评审 D6）。
      //
      // 上面那个 useEffect 切文件时会先 commit('', 'external') 同步清空画布（这是 D-7
      // 数据污染的修复）。但如果紧接着的 getContent **失败**了，画布就停在空字符串上，
      // 而此前既无 .catch 也无错误态——用户看到一个「空文件」，一敲键盘，800ms 后
      // autosave 就把这个空内容**盲写覆盖掉真实文件**。
      //
      // 也就是说：上一个数据丢失 bug 的修复，亲手造出了下一个数据丢失 bug。而且这个更
      // 狠——它不需要攻击者，一次网络抖动就够，且销毁的是用户不可恢复的作品。
      //
      // 根本解不是「加个 .catch 把错误吞掉」，而是**加载失败即禁写**：内容来源不可信时，
      // 任何写入都可能是覆盖。这道闸门收在 commit —— 所有写路径（user 输入、ai-final、
      // saveNow）都必经此处，不在调用点逐个打补丁。
      if (loadFailedRef.current) {
        clearSaveTimer()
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
    // 加载新文件：先把「加载失败」闸门复位，否则上一个文件的失败会误锁住这个文件。
    loadFailedRef.current = false
    // 切文件先同步清空内容：编辑器按 node.id 重挂载，但 content 是异步加载的——
    // 不清空则新编辑器实例带着上一个文件的内容挂载（excalidraw 场景残留 →
    // 自动保存把旧图写进新文件，D-7 数据污染）。external 不触发持久化。
    commit('', 'external')
    if (!selectedLeaf) return
    let alive = true
    store
      .getContent(selectedLeaf)
      .then((c) => {
        if (alive) commit(c, 'external')
      })
      .catch((err: unknown) => {
        if (!alive) return
        // D6：加载失败 → **禁写 + 可见错误态**。
        //
        // 绝不能静默：画布此刻是空的（上面刚 commit('')），用户看不出这是「加载失败」
        // 还是「这文件本来就是空的」。一旦他开始输入，autosave 会把空内容盖掉真实文件。
        // 置 loadFailedRef 后，commit 里的闸门会拦下所有写入。
        loadFailedRef.current = true
        setSaveState('load-error')
        console.error('[studio] 文件内容加载失败，已禁用保存以避免覆盖真实内容', {
          leafId: selectedLeaf.id,
          error: err,
        })
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leafId, store])

  // reloadContent 供错误态的「重试」按钮调用：重新拉一次，成功即解除禁写。
  const reloadContent = useCallback(() => {
    const leaf = selectedLeafRef.current
    if (!leaf) return
    setSaveState('idle')
    store
      .getContent(leaf)
      .then((c) => {
        loadFailedRef.current = false
        commit(c, 'external')
      })
      .catch(() => {
        loadFailedRef.current = true
        setSaveState('load-error')
      })
  }, [store, commit])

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

  // `?` 帮助浮层（T5-C #7）：输入框 / contenteditable / CodeMirror（.cm-content）里打 `?`
  // 是正常输入，绝不拦截；只有焦点在这些输入面之外时才开关帮助。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"], .cm-content')) return
      e.preventDefault()
      setHelpOpen((o) => !o)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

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

  // —— 上传门控（T5-B）：上传只在 codeset scope（SpaceStudioStore）且显式 allowUpload 时可用。
  // readOnly + allowUpload 的 Space 场景不受 readOnly 影响，保持可上传。
  // personal scope 上传不可用，但不是藏起入口——传 disabledReason 让 FileTree 明示禁用。
  const uploadEnabled = allowUpload && store instanceof SpaceStudioStore
  const uploadDisabledReason =
    !uploadEnabled && scope.kind === 'personal' ? t('studio.shell.uploadDisabledPersonal') : undefined

  // —— 桌面栏宽持久化（T5-B）：hideAi 用独立 key，只存/读资产+画布两栏布局。
  const layoutKey = showAi ? STUDIO_SHELL_LAYOUT_KEY : STUDIO_SHELL_LAYOUT_KEY_NO_AI
  // 与 CanvasPane 的 readReaderPreferences 同款：首渲染惰性读 localStorage（项目惯例）。
  const [savedLayout] = useState(() => readStudioShellLayout(layoutKey))
  const onShellLayoutChanged = useCallback(
    (layout: Layout) => {
      // 折叠轨只是临时视图状态，折叠宽度不写回持久化布局。
      if (assetsCollapsed || aiCollapsed) return
      writeStudioShellLayout(layoutKey, layout)
    },
    [layoutKey, assetsCollapsed, aiCollapsed],
  )
  const assetsPanelRef = useRef<PanelImperativeHandle | null>(null)
  const aiPanelRef = useRef<PanelImperativeHandle | null>(null)
  const collapseAssets = useCallback(() => {
    setAssetsCollapsed(true)
    assetsPanelRef.current?.collapse()
  }, [])
  const expandAssets = useCallback(() => {
    setAssetsCollapsed(false)
    assetsPanelRef.current?.expand()
  }, [])
  const collapseAi = useCallback(() => {
    setAiCollapsed(true)
    aiPanelRef.current?.collapse()
  }, [])
  const expandAi = useCallback(() => {
    setAiCollapsed(false)
    aiPanelRef.current?.expand()
  }, [])

  const helpButton = (
    <button
      type="button"
      data-testid="studio-help-button"
      aria-keyshortcuts="?"
      aria-label={t('studio.help.title')}
      title={t('studio.help.title')}
      onClick={() => setHelpOpen(true)}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400 dark:hover:text-blue-400"
    >
      <CircleHelp size={17} />
    </button>
  )

  const fileTree = (
    <FileTree
      nodes={nodes}
      loading={loading}
      selectedId={selectedId}
      onSelect={(id) => {
        // aiBusy 切文件（T5-C #8）：轻提示但绝不锁死——D-1 机制（node 变化 abort
        // in-flight 流并清 busy）原样保留，这里只补可见性。
        if (aiBusy && id !== selectedId) toast.info(t('studio.shell.aiBusySwitchNotice'))
        setSelectedId(id)
        // 窄屏：在资产抽屉里选中文件后立即回到画布。
        if (narrowViewport) setMobilePane(null)
      }}
      onCreateDraft={onCreateDraft}
      onCreateFolder={onCreateFolder}
      onRename={onRename}
      onDelete={onDelete}
      onMove={onMove}
      onAddReference={addReference}
      onCollapse={narrowViewport ? undefined : collapseAssets}
      header={lockScope ? undefined : <SpaceSwitcher scope={scope} onChange={setScope} />}
      headerActions={
        // 窄屏下工具动作改由画布上方工具条承载（见 narrowViewport 分支），抽屉里不重复渲染。
        !narrowViewport && toolbarActions ? (
          <span data-testid="studio-toolbar-actions" className="flex flex-none items-center gap-1">
            {toolbarActions}
          </span>
        ) : undefined
      }
      readOnly={readOnly}
      allowDelete={canDelete}
      onUpload={uploadEnabled ? onUpload : undefined}
      uploadDisabledReason={uploadDisabledReason}
      showReference={showAi}
      footerAction={narrowViewport ? undefined : helpButton}
    />
  )
  const recentFiles = useMemo(() => {
    if (scope.kind !== 'personal') return []
    return nodes.filter((item) => item.kind !== 'folder')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name))
      .slice(0, 4)
  }, [nodes, scope.kind])
  const canvas = (
    // G5 视图级 ErrorBoundary：canvas 崩溃不带垮 FileTree/AI 区；resetKeys 含
    // scope + 当前文件，切文件/切空间后自动恢复。写路径（commit/persistContent）
    // 在壳层，不在边界内，数据写入错误不被捕获吞掉。
    <ErrorBoundary resetKeys={[currentScopeKey, leafId]} testId="studio-canvas-error" className="h-full min-h-0 flex-1">
      <CanvasPane
        node={selectedLeaf}
        recentFiles={recentFiles}
        canUploadFiles={uploadEnabled}
        onOpenFile={setSelectedId}
        value={content}
        commitMeta={contentMeta}
        onChange={onContentChange}
        annotations={annForNode}
        onCommitAnnotation={addAnnotation}
        annotationsProcessing={aiBusy}
        saveState={saveState}
        onSaveNow={saveNow}
        onReloadContent={reloadContent}
        onVisualExporterChange={setVisualExporter}
        readOnly={readOnly}
        onRequestEdit={onRequestEdit ? requestEdit : undefined}
        onAddSelectionReference={showAi ? addSelectionReference : undefined}
        onSelectionProviderChange={showAi ? setSelectionProvider : undefined}
        onCreateDraft={readOnly ? undefined : onCreateDraft}
      />
    </ErrorBoundary>
  )
  const aiPanel = showAi ? (
    // G5：AI 区崩溃同样局部化（Canvas/FileTree 仍在）。
    <ErrorBoundary resetKeys={[currentScopeKey, leafId]} testId="studio-ai-error" className="h-full">
      {/* AiPanel 内部定宽 w-[360px]（本批只读不可改）：用后代选择器把它拉成撑满面板。 */}
      <div id="studio-ai-pane" className="h-full min-h-0 overflow-hidden [&>section]:w-full [&>section]:min-w-0">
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
          onCollapse={narrowViewport ? undefined : collapseAi}
        />
      </div>
    </ErrorBoundary>
  ) : null

  // 折叠轨迁共享件 PaneRailChrome（T5-C #3）：只用于 collapsed rail——完整包裹会在
  // 展开态叠出第二个面板头（FileTree/AiPanel 各自已有 header），详见 T5-C 报告。
  const assetsRail = (
    <div className="flex h-full flex-col items-center">
      <div className="min-h-0 flex-1">
        <PaneRailChrome
          side="left"
          title={t('studio.shell.drawerAssetsTitle')}
          expanded={false}
          onToggle={() => expandAssets()}
          aria-controls="studio-assets-pane"
          toggleLabel={t('studio.shell.expandAssets')}
        />
      </div>
      {helpButton}
    </div>
  )
  const aiRail = (
    <PaneRailChrome
      side="right"
      title={t('studio.shell.drawerAiTitle')}
      expanded={false}
      onToggle={() => expandAi()}
      aria-controls="studio-ai-pane"
      toggleLabel={t('studio.shell.expandAi')}
    />
  )
  // 展开态面板容器携带与折叠轨 aria-controls 对应的稳定 id（两种状态互斥渲染，id 不重复）。
  const assetsPane = (
    <div id="studio-assets-pane" className="h-full min-h-0 w-full">
      {fileTree}
    </div>
  )

  // `?` 帮助浮层（T5-C #7）：可点击按钮（aria-keyshortcuts）+ Radix Dialog
  // （role/标题/关闭按钮/ESC 关闭均由 Dialog 语义承担），文案走 messages。
  const helpDialog = (
    <Dialog.Root open={helpOpen} onOpenChange={setHelpOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[1px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[16%] z-50 w-[min(520px,92vw)] -translate-x-1/2 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl dark:border-gray-800 dark:bg-gray-900"
        >
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <Dialog.Title className="text-[14px] font-semibold">{t('studio.help.title')}</Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t('studio.help.close')}
                className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              >
                <X size={15} />
              </button>
            </Dialog.Close>
          </div>
          <div className="max-h-[60vh] overflow-y-auto px-4 py-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
              {t('studio.help.sectionShortcuts')}
            </h3>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-gray-600 dark:text-gray-300">
              {list('studio.help.shortcuts').map((item) => (
                <li key={item}>· {item}</li>
              ))}
            </ul>
            <h3 className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
              {t('studio.help.sectionAi')}
            </h3>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-gray-600 dark:text-gray-300">
              {list('studio.help.ai').map((item) => (
                <li key={item}>· {item}</li>
              ))}
            </ul>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )

  // —— 窄屏（<lg）：单栏画布 + 底部 tab bar；资产/AI 走 T5-A ResponsivePaneDrawer。
  // 桌面与窄屏互斥渲染（不是 CSS 双副本常驻），保证 AiPanel 任意时刻只有一个实例。
  if (narrowViewport) {
    const tabCls = (active: boolean) =>
      `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${
        active
          ? 'text-blue-600 dark:text-blue-400'
          : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
      }`
    return (
      <div
        data-testid="studio-shell"
        data-studio-scope={scope.kind}
        data-project-id={scope.kind === 'codeset' ? scope.projectId : undefined}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        {toolbarActions && (
          // T5-D：窄屏工具条（如 Space 页 Lexicon 触发器）——不藏进抽屉，直接可达。
          <div
            data-testid="studio-toolbar-actions"
            className="flex flex-none items-center justify-end gap-2 border-b border-gray-100 px-3 py-1.5 dark:border-gray-800"
          >
            {toolbarActions}
          </div>
        )}
        <div className="flex min-h-0 flex-1 overflow-hidden">{canvas}</div>
        <nav
          data-testid="studio-mobile-tabbar"
          className="flex flex-none items-stretch border-t border-gray-100 dark:border-gray-800"
        >
          <button
            type="button"
            data-testid="studio-mobile-tab-assets"
            data-active={mobilePane === 'assets'}
            onClick={() => setMobilePane((p) => (p === 'assets' ? null : 'assets'))}
            className={tabCls(mobilePane === 'assets')}
          >
            <FolderTree size={16} />
            {t('studio.shell.tabAssets')}
          </button>
          <button
            type="button"
            data-testid="studio-mobile-tab-canvas"
            data-active={mobilePane === null}
            onClick={() => setMobilePane(null)}
            className={tabCls(mobilePane === null)}
          >
            <PenSquare size={16} />
            {t('studio.shell.tabCanvas')}
          </button>
          {showAi && (
            <button
              type="button"
              data-testid="studio-mobile-tab-ai"
              data-active={mobilePane === 'ai'}
              onClick={() => setMobilePane((p) => (p === 'ai' ? null : 'ai'))}
              className={tabCls(mobilePane === 'ai')}
            >
              <MessageSquare size={16} />
              {t('studio.shell.tabAi')}
            </button>
          )}
          {helpButton}
        </nav>
        <ResponsivePaneDrawer
          open={mobilePane === 'assets'}
          onOpenChange={(open) => {
            if (!open) setMobilePane(null)
          }}
          title={t('studio.shell.drawerAssetsTitle')}
          side="left"
        >
          {fileTree}
        </ResponsivePaneDrawer>
        {showAi && (
          <ResponsivePaneDrawer
            open={mobilePane === 'ai'}
            onOpenChange={(open) => {
              if (!open) setMobilePane(null)
            }}
            title={t('studio.shell.drawerAiTitle')}
            side="right"
          >
            {aiPanel}
          </ResponsivePaneDrawer>
        )}
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} nodes={nodes} onSelect={setSelectedId} />
        {helpDialog}
      </div>
    )
  }

  // —— 桌面（lg+）：三栏可调宽工作台（react-resizable-panels），栏宽持久化到 localStorage。
  // Group 依赖 ResizeObserver；极端环境（如无 ResizeObserver 的测试 jsdom）退化为
  // 固定宽三栏——功能不缺失，只是丢掉拖拽调宽。
  if (typeof window === 'undefined' || typeof window.ResizeObserver !== 'function') {
    return (
      <div
        data-testid="studio-shell"
        data-studio-scope={scope.kind}
        data-project-id={scope.kind === 'codeset' ? scope.projectId : undefined}
        className="flex min-h-0 flex-1 overflow-hidden"
      >
        <div className={`min-h-0 flex-none overflow-hidden ${assetsCollapsed ? 'w-9' : 'w-[264px]'}`}>
          {assetsCollapsed ? assetsRail : assetsPane}
        </div>
        {canvas}
        {showAi && (
          <div className={`min-h-0 flex-none overflow-hidden ${aiCollapsed ? 'w-9' : 'w-[360px]'}`}>
            {aiCollapsed ? aiRail : aiPanel}
          </div>
        )}
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} nodes={nodes} onSelect={setSelectedId} />
        {helpDialog}
      </div>
    )
  }

  return (
    <div
      data-testid="studio-shell"
      data-studio-scope={scope.kind}
      data-project-id={scope.kind === 'codeset' ? scope.projectId : undefined}
      className="flex min-h-0 flex-1 overflow-hidden"
    >
      <Group
        orientation="horizontal"
        defaultLayout={savedLayout}
        onLayoutChanged={onShellLayoutChanged}
        className="min-h-0 flex-1"
        id="studio-desktop-panels"
      >
        <Panel
          id="assets"
          panelRef={assetsPanelRef}
          collapsible
          collapsedSize="36px"
          defaultSize="264px"
          minSize="200px"
          className="min-h-0 overflow-hidden"
        >
          {assetsCollapsed ? assetsRail : assetsPane}
        </Panel>
        <Separator
          id="studio-separator-assets"
          className="w-1 flex-none cursor-col-resize bg-gray-100 transition-colors hover:bg-blue-300 dark:bg-gray-800 dark:hover:bg-blue-700"
        />
        <Panel id="canvas" minSize="320px" className="min-h-0 overflow-hidden">
          <div className="flex h-full min-h-0">{canvas}</div>
        </Panel>
        {showAi && (
          <>
            <Separator
              id="studio-separator-ai"
              className="w-1 flex-none cursor-col-resize bg-gray-100 transition-colors hover:bg-blue-300 dark:bg-gray-800 dark:hover:bg-blue-700"
            />
            <Panel
              id="ai"
              panelRef={aiPanelRef}
              collapsible
              collapsedSize="36px"
              defaultSize="360px"
              minSize="280px"
              className="min-h-0 overflow-hidden"
            >
              {aiCollapsed ? aiRail : aiPanel}
            </Panel>
          </>
        )}
      </Group>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} nodes={nodes} onSelect={setSelectedId} />
      {helpDialog}
    </div>
  )
}
