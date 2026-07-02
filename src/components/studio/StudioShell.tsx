'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronsLeft, ChevronsRight } from 'lucide-react'

import { getStudioStore } from '@/lib/studio/getStore'
import type { StudioNode, FileType } from '@/lib/studio/store'
import { uniqueSiblingName } from '@/lib/studio/tree'
import type { CanvasAnnotation } from '@/lib/studio/annotations'
import { fetchStudioVisionCapability, type StudioVisionCapability } from '@/lib/studio/capabilities'
import type { VisualImageExporter } from '@/lib/studio/annotatedImage'
import type { ContentCommitMeta, ContentOrigin, SaveState } from '@/lib/studio/contentCommit'
import FileTree from './FileTree'
import CanvasPane from './CanvasPane'
import AiPanel, { type ChatReference } from './AiPanel'
import CommandPalette from './CommandPalette'

/* The Studio shell (route /studio): the 3-pane creation workbench — Workspace tree │
   type-aware Canvas │ AI panel. Owns the selected file's content (single source of truth,
   so the AI Capture bundle sees live source) and the chat references ("add to chat").
   Talks only to the StudioStore adapter; no system dialogs (rename/create are inline). */

const store = getStudioStore()

export default function StudioShell() {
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

  const refresh = useCallback(async () => {
    const t = await store.tree()
    setNodes(t)
    return t
  }, [])

  useEffect(() => {
    refresh().finally(() => setLoading(false))
  }, [refresh])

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

  const persistContent = useCallback(async (leaf: StudioNode, nextContent: string) => {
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
  }, [])

  const commit = useCallback(
    (nextContent: string, origin: ContentOrigin) => {
      contentRef.current = nextContent
      setContent(nextContent)
      commitRevision.current += 1
      setContentMeta({ origin, revision: commitRevision.current })

      const leaf = selectedLeafRef.current
      if (!leaf || origin === 'external') {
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
        setSaveState('saving')
        if (!streamSaveTimer.current) {
          streamSaveTimer.current = setTimeout(() => {
            streamSaveTimer.current = null
            const currentLeaf = selectedLeafRef.current
            if (currentLeaf) persistContent(currentLeaf, contentRef.current).catch(() => {})
          }, 3000)
        }
        return
      }

      persistContent(leaf, nextContent).catch(() => {})
    },
    [clearSaveTimer, clearStreamSaveTimer, persistContent],
  )

  // Load the selected file's content — the edit target shared with the AI Capture bundle.
  useEffect(() => {
    setSaveState('idle')
    if (!selectedLeaf) {
      commit('', 'external')
      return
    }
    let alive = true
    store.getContent(selectedLeaf).then((c) => {
      if (alive) commit(c, 'external')
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leafId])

  const onContentChange = useCallback((v: string) => commit(v, 'user'), [commit])
  const onStreamSource = useCallback((v: string) => commit(v, 'ai-stream'), [commit])
  const applyEdit = useCallback((editedSource: string) => commit(editedSource, 'ai-final'), [commit])

  function saveNow() {
    const leaf = selectedLeafRef.current
    if (!leaf) return
    clearSaveTimer()
    clearStreamSaveTimer()
    persistContent(leaf, contentRef.current).catch(() => {})
  }

  // Await a flush of the current content (used before an AI plan so the backend sees it).
  async function flushSave() {
    const leaf = selectedLeafRef.current
    if (!leaf) return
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
  const addReference = useCallback(async (node: StudioNode) => {
    if (node.kind === 'folder') return
    const refContent = await store.getContent(node)
    setReferences((cur) =>
      cur.some((r) => r.id === node.id) ? cur : [...cur, { id: node.id, name: node.name, content: refContent }],
    )
  }, [])
  const removeReference = useCallback((id: string) => setReferences((s) => s.filter((r) => r.id !== id)), [])

  // ⌘L / Ctrl+L → add the current file to the chat context (mirrors the prototype).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      } else if ((e.metaKey || e.ctrlKey) && (e.key === 'l' || e.key === 'L') && selectedLeaf) {
        e.preventDefault()
        addReference(selectedLeaf)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedLeaf, addReference])

  const onCreateDraft = useCallback(
    async (parentId: string | null, type: FileType) => {
      const def = type === 'markdown' ? 'Untitled document' : `Untitled ${type}`
      const n = await store.createDraft(parentId, type, uniqueSiblingName(nodes, parentId, def))
      await refresh()
      setSelectedId(n.id)
      return n
    },
    [nodes, refresh],
  )

  const onCreateFolder = useCallback(
    async (parentId: string | null) => {
      const n = await store.createFolder(parentId, uniqueSiblingName(nodes, parentId, 'New folder'))
      await refresh()
      return n
    },
    [nodes, refresh],
  )

  const onRename = useCallback(
    async (id: string, name: string) => {
      const nm = name.trim()
      if (!nm) return
      await store.rename(id, nm)
      await refresh()
    },
    [refresh],
  )

  const onDelete = useCallback(
    async (id: string) => {
      await store.remove(id, true)
      if (selectedId === id) setSelectedId(null)
      setReferences((s) => s.filter((r) => r.id !== id))
      await refresh()
    },
    [refresh, selectedId],
  )

  const onMove = useCallback(
    async (id: string, newParentId: string | null) => {
      await store.move(id, newParentId)
      await refresh()
    },
    [refresh],
  )

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <div className={`min-h-0 flex-none overflow-hidden transition-[width] duration-150 ${assetsCollapsed ? 'w-9' : 'w-[264px]'}`}>
        {assetsCollapsed ? (
          <section className="flex h-full min-h-0 flex-col items-center border-r border-gray-100 py-3 dark:border-gray-800">
            <button
              onClick={() => setAssetsCollapsed(false)}
              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              title="Expand assets"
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
      />
      <div className={`min-h-0 flex-none overflow-hidden transition-[width] duration-150 ${aiCollapsed ? 'w-9' : 'w-[360px]'}`}>
        {aiCollapsed ? (
          <section className="flex h-full min-h-0 flex-col items-center border-l border-gray-100 py-3 dark:border-gray-800">
            <button
              onClick={() => setAiCollapsed(false)}
              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              title="Expand AI assistant"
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
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} nodes={nodes} onSelect={setSelectedId} />
    </div>
  )
}
