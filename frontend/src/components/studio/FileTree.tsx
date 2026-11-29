'use client'

import { useEffect, useMemo, useRef, useState, type DragEvent, type JSX, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import {
  Folder,
  FolderOpen,
  ChevronRight,
  Plus,
  Search,
  Pencil,
  Trash2,
  AtSign,
  ChevronsLeft,
  FileQuestion,
  Image as ImageIcon,
  Table2,
  Upload,
} from 'lucide-react'

import { type StudioNode, type FileType, fileTypeOf, ENGINE_EXT } from '@/lib/studio/store'
import { useI18n } from '@/lib/i18n'
import { canMoveNode, childrenOf, pathForNode } from '@/lib/studio/tree'
import { FileTypeIcon } from '@/components/studio/FileTypeIcon'
import { ConfirmDialog } from '@/components/hf/ConfirmDialog'

/* Left pane: the per-user Workspace tree (folders + mixed-type drafts) with live file and folder totals. All naming is INLINE (no system dialogs): creating a file/folder drops you
   straight into an inline rename; ✎ renames; deletion asks via the shared danger
   ConfirmDialog (T5-D, carries the node name); @ adds the file to the AI chat context (⌘L).
   Mirrors the prototype's 资产 tree, HF-native. */

type Props = {
  nodes: StudioNode[]
  loading: boolean
  selectedId: string | null
  onSelect: (id: string) => void
  onCreateDraft: (parentId: string | null, type: FileType) => Promise<StudioNode>
  onCreateFolder: (parentId: string | null) => Promise<StudioNode>
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
  onMove: (id: string, newParentId: string | null) => void
  onAddReference: (node: StudioNode) => void
  onCollapse?: () => void
  /** task 202607050629：树顶插槽（Space 切换器）。 */
  header?: ReactNode
  /** T5-D：资产区 header 右侧的工具动作插槽（如 Space 页 Lexicon 触发器）。 */
  headerActions?: ReactNode
  footerAction?: ReactNode
  /** 只读模式：无新建/重命名/移动/拖拽（Space 页）。 */
  readOnly?: boolean
  /** 只读模式下是否仍允许删除（Space 页开）。 */
  allowDelete?: boolean
  /** 提供时显示上传按钮（codeset space）。 */
  onUpload?: (parentId: string | null, file: File) => Promise<void>
  /** 上传不可用时的原因文案（T5-B）：提供时渲染禁用态按钮 + 说明，而不是把入口藏起来。 */
  uploadDisabledReason?: string
  /** 是否显示「加入 AI 对话」入口（Space 页隐藏 AI 面板时关掉）。 */
  showReference?: boolean
}

type TreeContextMenu = {
  nodeId: string
  x: number
  y: number
  view: 'actions' | 'move'
}

const NEW_TYPES: { type: FileType; label: string; zh: string }[] = [
  { type: 'markdown', label: 'Markdown document', zh: 'Markdown 文档' },
  { type: 'mermaid', label: 'Mermaid diagram', zh: 'Mermaid 图' },
  { type: 'excalidraw', label: 'Excalidraw board', zh: 'Excalidraw 画板' },
  { type: 'drawio', label: 'Draw.io diagram', zh: 'Draw.io 图' },
  { type: 'd2', label: 'D2 diagram', zh: 'D2 图' },
  { type: 'graphviz', label: 'Graphviz diagram', zh: 'Graphviz 图' },
  { type: 'plantuml', label: 'PlantUML diagram', zh: 'PlantUML 图' },
  { type: 'markmap', label: 'Markmap mind map', zh: 'Markmap 思维导图' },
]

const ROOT_DROP_TARGET = '__studio-root-drop__'

function spaceKindIcon(kind: string | undefined) {
  if (kind === 'csv') return <Table2 size={14} className="flex-none text-teal-600" />
  if (kind === 'image' || kind === 'svg') return <ImageIcon size={14} className="flex-none text-pink-500" />
  if (kind === 'unknown') return <FileQuestion size={14} className="flex-none text-gray-400" />
  return null
}

export default function FileTree(props: Props) {
  const { nodes, readOnly = false, allowDelete = true, showReference = true } = props
  const { locale, t } = useI18n()
  const zh = locale === 'zh'
  const uploadInputRef = useRef<HTMLInputElement | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [menuOpen, setMenuOpen] = useState(false)
  const [q, setQ] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingValue, setEditingValue] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dropTargetId, setDropTargetId] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<TreeContextMenu | null>(null)
  // —— 树 a11y（T5-C #6）：roving tabindex 的当前行 + 树容器 ref。
  const [activeId, setActiveId] = useState<string | null>(null)
  const treeRef = useRef<HTMLDivElement | null>(null)

  const folderCount = nodes.filter((node) => node.kind === 'folder').length
  const fileCount = nodes.length - folderCount
  const query = q.trim().toLowerCase()
  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  const selectedPath = pathForNode(nodes, props.selectedId).join(' / ')
  const contextNode = contextMenu ? nodeById.get(contextMenu.nodeId) ?? null : null

  const visibleIds = useMemo(() => {
    if (!query) return null
    const visible = new Set<string>()

    function visit(node: StudioNode): boolean {
      const selfMatches = node.name.toLowerCase().includes(query)
      let childMatches = false
      if (node.kind === 'folder') {
        for (const child of childrenOf(nodes, node.id)) {
          if (visit(child)) childMatches = true
        }
      }
      if (selfMatches || childMatches) visible.add(node.id)
      return selfMatches || childMatches
    }

    childrenOf(nodes, null).forEach(visit)
    return visible
  }, [nodes, query])

  const moveTargets = useMemo(() => {
    if (!contextNode) return []
    return nodes
      .filter((node) => node.kind === 'folder' && canMoveNode(nodes, contextNode.id, node.id))
      .sort((a, b) => pathForNode(nodes, a.id).join(' / ').localeCompare(pathForNode(nodes, b.id).join(' / ')))
  }, [contextNode, nodes])

  // —— 扁平化可见行（T5-C #6）：渲染与键盘导航共用同一份真源，避免两套可见性逻辑分叉。
  // 搜索态按可见结果工作；空文件夹占位行不是 treeitem，不参与导航。
  const flatRows = useMemo(() => {
    const out: ({ node: StudioNode; depth: number; open: boolean } | { emptyFor: string; depth: number })[] = []
    const visit = (pid: string | null, depth: number) => {
      for (const node of childrenOf(nodes, pid)) {
        if (visibleIds && !visibleIds.has(node.id)) continue
        const isFolder = node.kind === 'folder'
        const open = expanded.has(node.id) || (!!query && !!visibleIds?.has(node.id))
        out.push({ node, depth, open })
        if (!isFolder || !open) continue
        const before = out.length
        visit(node.id, depth + 1)
        if (out.length === before && !query) out.push({ emptyFor: node.id, depth: depth + 1 })
      }
    }
    visit(null, 0)
    return out
  }, [nodes, visibleIds, expanded, query])

  const navRows = useMemo(
    () => flatRows.filter((row): row is { node: StudioNode; depth: number; open: boolean } => 'node' in row),
    [flatRows],
  )

  useEffect(() => {
    const closeContextMenu = () => setContextMenu(null)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setContextMenu(null)
    }
    window.addEventListener('click', closeContextMenu)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('click', closeContextMenu)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const toggle = (id: string) =>
    setExpanded((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  // roving tabindex：整棵树只有 activeId 行 tabIndex=0。activeId 失效（删除/搜索过滤）
  // 时回落到当前选中文件，其次第一行。
  useEffect(() => {
    const ids = navRows.map((row) => row.node.id)
    if (activeId && ids.includes(activeId)) return
    setActiveId(props.selectedId && ids.includes(props.selectedId) ? props.selectedId : ids[0] ?? null)
  }, [navRows, activeId, props.selectedId])

  function focusTreeRow(id: string) {
    setActiveId(id)
    const el = Array.from(treeRef.current?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? []).find(
      (item) => item.dataset.nodeId === id,
    )
    el?.focus()
  }

  // 树键盘导航（WAI-ARIA treeview）：↑/↓ 移动，→ 展开或进第一个子节点，← 收起或回父节点，
  // Home/End 跳首尾，Enter/Space 选中文件或切换目录展开。
  function onTreeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    // inline rename input、删除确认按钮、context menu 内部交互不被树快捷键劫持：
    // 只有焦点在 treeitem 行本体上时树键才生效。
    if (target.closest('input, textarea, select, button, [contenteditable="true"]')) return
    if (navRows.length === 0) return
    const ids = navRows.map((row) => row.node.id)
    const fromId = target.dataset?.nodeId && ids.includes(target.dataset.nodeId) ? target.dataset.nodeId : activeId
    const index = fromId ? ids.indexOf(fromId) : -1
    const row = index >= 0 ? navRows[index] : null

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        focusTreeRow(ids[Math.min(index + 1, ids.length - 1)])
        break
      case 'ArrowUp':
        event.preventDefault()
        focusTreeRow(ids[Math.max(index - 1, 0)])
        break
      case 'Home':
        event.preventDefault()
        focusTreeRow(ids[0])
        break
      case 'End':
        event.preventDefault()
        focusTreeRow(ids[ids.length - 1])
        break
      case 'ArrowRight': {
        if (!row) break
        event.preventDefault()
        if (row.node.kind === 'folder') {
          if (!row.open) {
            setExpanded((cur) => new Set(cur).add(row.node.id))
          } else {
            const child = navRows[index + 1]
            if (child && child.node.parentId === row.node.id) focusTreeRow(child.node.id)
          }
        }
        break
      }
      case 'ArrowLeft': {
        if (!row) break
        event.preventDefault()
        if (row.node.kind === 'folder' && row.open) {
          setExpanded((cur) => {
            const next = new Set(cur)
            next.delete(row.node.id)
            return next
          })
        } else if (row.node.parentId && ids.includes(row.node.parentId)) {
          focusTreeRow(row.node.parentId)
        }
        break
      }
      case 'Enter':
      case ' ': {
        if (!row) break
        event.preventDefault()
        if (row.node.kind === 'folder') toggle(row.node.id)
        else props.onSelect(row.node.id)
        break
      }
    }
  }

  function startEdit(node: StudioNode) {
    setConfirmDeleteId(null)
    setContextMenu(null)
    setEditingId(node.id)
    setEditingValue(node.name)
  }
  function commitEdit() {
    if (editingId) props.onRename(editingId, editingValue)
    setEditingId(null)
  }
  async function createAndEdit(parentId: string | null, make: () => Promise<StudioNode>) {
    setMenuOpen(false)
    setContextMenu(null)
    if (parentId) {
      setExpanded((cur) => new Set(cur).add(parentId))
    }
    const n = await make()
    startEdit(n)
  }

  function requestMove(id: string, newParentId: string | null) {
    if (!canMoveNode(nodes, id, newParentId)) {
      setContextMenu(null)
      return
    }
    if (newParentId) {
      setExpanded((cur) => new Set(cur).add(newParentId))
    }
    setContextMenu(null)
    props.onMove(id, newParentId)
  }

  function dragNodeId(event: DragEvent): string | null {
    return event.dataTransfer.getData('text/plain') || draggingId
  }

  function onRootDragOver(event: DragEvent<HTMLDivElement>) {
    if (!draggingId || !canMoveNode(nodes, draggingId, null)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setDropTargetId(ROOT_DROP_TARGET)
  }

  function onRootDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    const id = dragNodeId(event)
    if (id) requestMove(id, null)
    setDraggingId(null)
    setDropTargetId(null)
  }

  const renderRow = (node: StudioNode, depth: number, open: boolean): JSX.Element => {
      const isFolder = node.kind === 'folder'
      const sel = node.id === props.selectedId
      const editing = node.id === editingId
      const confirming = node.id === confirmDeleteId
      const t = isFolder ? null : fileTypeOf(node)
      const dropActive = dropTargetId === node.id
      const row = (
        <div
          key={node.id}
          role="treeitem"
          aria-level={depth + 1}
          aria-selected={sel}
          aria-expanded={isFolder ? open : undefined}
          tabIndex={node.id === activeId ? 0 : -1}
          onFocus={() => setActiveId(node.id)}
          data-testid="studio-tree-node"
          data-node-id={node.id}
          data-node-kind={node.kind}
          data-selected={sel ? 'true' : 'false'}
          draggable={!editing && !readOnly}
          title={pathForNode(nodes, node.id).join(' / ')}
          onClick={() => {
            if (editing) return
            isFolder ? toggle(node.id) : props.onSelect(node.id)
          }}
          onContextMenu={(event) => {
            event.preventDefault()
            setMenuOpen(false)
            setConfirmDeleteId(null)
            setContextMenu({ nodeId: node.id, x: event.clientX, y: event.clientY, view: 'actions' })
          }}
          onDragStart={(event) => {
            if (editing) {
              event.preventDefault()
              return
            }
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData('text/plain', node.id)
            setDraggingId(node.id)
            setContextMenu(null)
          }}
          onDragEnd={() => {
            setDraggingId(null)
            setDropTargetId(null)
          }}
          onDragOver={(event) => {
            if (!isFolder) {
              event.stopPropagation()
              setDropTargetId(null)
              return
            }
            if (!draggingId || !canMoveNode(nodes, draggingId, node.id)) return
            event.preventDefault()
            event.stopPropagation()
            event.dataTransfer.dropEffect = 'move'
            setDropTargetId(node.id)
          }}
          onDrop={(event) => {
            if (!isFolder) {
              event.preventDefault()
              event.stopPropagation()
              setDraggingId(null)
              setDropTargetId(null)
              return
            }
            event.preventDefault()
            event.stopPropagation()
            const id = dragNodeId(event)
            if (id) requestMove(id, node.id)
            setDraggingId(null)
            setDropTargetId(null)
          }}
          className={`group flex items-center gap-1.5 rounded-md py-1 pr-1.5 text-[13px] transition-colors ${
            editing ? '' : 'cursor-pointer'
          } ${
            dropActive
              ? 'bg-blue-50 ring-1 ring-blue-200 dark:bg-blue-950/40 dark:ring-blue-800'
              : ''
          } ${
            sel && !editing
              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
              : 'hover:bg-gray-100 dark:hover:bg-gray-800'
          }`}
          style={{ paddingLeft: 8 + depth * 14 }}
        >
          {isFolder ? (
            <>
              <ChevronRight
                size={13}
                className={`flex-none text-gray-400 transition-transform ${open ? 'rotate-90' : ''}`}
              />
              {open ? (
                <FolderOpen size={14} className="flex-none text-gray-400" />
              ) : (
                <Folder size={14} className="flex-none text-gray-400" />
              )}
            </>
          ) : (
            <>
              <span className="w-[13px] flex-none" />
              {spaceKindIcon(node.spaceFileKind) ?? <FileTypeIcon type={t!} className="flex-none" />}
            </>
          )}

          {editing ? (
            <input
              autoFocus
              value={editingValue}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setEditingValue(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitEdit()
                else if (e.key === 'Escape') setEditingId(null)
              }}
              className="min-w-0 flex-1 rounded border border-blue-400 bg-white px-1 text-[13px] outline-none dark:bg-gray-900"
            />
          ) : (
            <span className="flex-1 truncate">
              {node.name}
              {t && !node.spacePath && <span className="text-gray-400 dark:text-gray-500">.{ENGINE_EXT[t]}</span>}
            </span>
          )}

          {!editing && !confirming && (
            <span className="hidden flex-none items-center gap-0.5 group-hover:flex">
              {!isFolder && showReference && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    props.onAddReference(node)
                  }}
                  className="rounded p-0.5 text-gray-400 hover:text-blue-600"
                  title={zh ? '加入 AI 对话 (⌘L)' : 'Add to AI chat (⌘L)'}
                >
                  <AtSign size={12} />
                </button>
              )}
              {!readOnly && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    startEdit(node)
                  }}
                  className="rounded p-0.5 text-gray-400 hover:text-blue-600"
                  title={zh ? '重命名' : 'Rename'}
                >
                  <Pencil size={12} />
                </button>
              )}
              {allowDelete && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    setConfirmDeleteId(node.id)
                  }}
                  className="rounded p-0.5 text-gray-400 hover:text-rose-500"
                  title={zh ? '删除' : 'Delete'}
                >
                  <Trash2 size={12} />
                </button>
              )}
            </span>
          )}
        </div>
      )
      return row
  }

  const rootRows = flatRows.map((flatRow) =>
    'emptyFor' in flatRow ? (
      <div
        key={`${flatRow.emptyFor}-empty`}
        className="py-1 pr-1.5 text-[12px] text-gray-400"
        style={{ paddingLeft: 8 + flatRow.depth * 14 }}
      >
        {zh ? '空文件夹' : 'Empty folder'}
      </div>
    ) : (
      renderRow(flatRow.node, flatRow.depth, flatRow.open)
    ),
  )

  return (
    <section className="flex h-full min-h-0 w-full flex-none flex-col border-r border-gray-100 dark:border-gray-800">
      <div className="flex items-center justify-between px-3.5 pb-2.5 pt-3.5">
        <span className="flex items-center gap-2">
          <span className="text-[13px] font-semibold tracking-wide">{zh ? '资产' : 'Assets'}</span>
          <span className="font-mono text-[11px] text-gray-400">{nodes.length} {zh ? '项' : 'items'}</span>
        </span>
        <span className="flex items-center gap-1">
          {props.headerActions}
          {props.onCollapse && (
            <button
              onClick={props.onCollapse}
              aria-expanded={true}
              aria-controls="studio-assets-pane"
              aria-label={t('studio.shell.collapseAssets')}
              className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              title={t('studio.shell.collapseAssets')}
            >
              <ChevronsLeft size={14} />
            </button>
          )}
        </span>
      </div>

      {props.header}

      {selectedPath && (
        <div
          data-testid="studio-selected-path"
          data-selected-id={props.selectedId ?? ''}
          className="-mt-1 truncate px-3.5 pb-2 text-[11px] text-gray-400"
          title={selectedPath}
        >
          {selectedPath}
        </div>
      )}

      <div className="px-3.5 pb-2">
        <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-gray-400 dark:border-gray-800 dark:bg-gray-900">
          <Search size={13} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={zh ? '搜索文件...' : 'Search files...'}
            className="w-full bg-transparent text-[12px] text-gray-700 outline-none dark:text-gray-200"
          />
        </div>
      </div>

      {props.onUpload ? (
        <div className="px-3.5 pb-2">
          <input
            ref={uploadInputRef}
            type="file"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) await props.onUpload!(null, file)
            }}
          />
          <button
            data-testid="studio-upload-button"
            onClick={() => uploadInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-300 py-1.5 text-[12px] text-gray-500 hover:border-emerald-400 hover:text-emerald-600 dark:border-gray-700"
          >
            <Upload size={13} /> {zh ? '上传文件' : 'Upload file'}
          </button>
        </div>
      ) : props.uploadDisabledReason ? (
        <div className="px-3.5 pb-2">
          <button
            type="button"
            disabled
            data-testid="studio-upload-button"
            data-upload-disabled="true"
            title={props.uploadDisabledReason}
            className="flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-200 py-1.5 text-[12px] text-gray-400 dark:border-gray-800"
          >
            <Upload size={13} /> {zh ? '上传文件' : 'Upload file'}
          </button>
          <p data-testid="studio-upload-disabled-reason" className="mt-1 text-[11px] leading-snug text-gray-400">
            {props.uploadDisabledReason}
          </p>
        </div>
      ) : null}

      <div className={`relative px-3.5 pb-2 ${readOnly ? 'hidden' : ''}`}>
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-300 py-1.5 text-[12px] text-gray-500 hover:border-blue-400 hover:text-blue-600 dark:border-gray-700"
        >
          <Plus size={13} /> {zh ? '新建' : 'New'}
        </button>
        {menuOpen && (
          <div className="absolute left-3.5 right-3.5 z-20 mt-1 rounded-lg border border-gray-100 bg-white py-1 shadow-lg dark:border-gray-800 dark:bg-gray-900">
            <button
              onClick={() => createAndEdit(null, () => props.onCreateFolder(null))}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <Folder size={13} className="text-gray-400" /> {zh ? '文件夹' : 'Folder'}
            </button>
            <div className="my-1 border-t border-gray-100 dark:border-gray-800" />
            {NEW_TYPES.map((x) => (
              <button
                key={x.type}
                onClick={() => createAndEdit(null, () => props.onCreateDraft(null, x.type))}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                <FileTypeIcon type={x.type} size={13} className="flex-none" /> {zh ? x.zh : x.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        ref={treeRef}
        role="tree"
        aria-label={t('studio.fileTree.treeLabel')}
        onKeyDown={onTreeKeyDown}
        className={`no-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-2 transition-colors ${
          dropTargetId === ROOT_DROP_TARGET ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
        }`}
        onDragOver={onRootDragOver}
        onDrop={onRootDrop}
      >
        {props.loading ? (
          <div className="px-2 py-4 text-[12px] text-gray-400">{zh ? '加载中...' : 'Loading...'}</div>
        ) : rootRows.length > 0 ? (
          rootRows
        ) : (
          <div className="px-2 py-4 text-[12px] text-gray-400">{query ? (zh ? '没有匹配的文件。' : 'No matching files.') : zh ? '还没有文件，新建一个草稿开始吧。' : 'No files yet. Create a draft to start.'}</div>
        )}
      </div>

      {contextMenu && contextNode && (
        <div
          className="fixed z-50 w-[238px] overflow-hidden rounded-lg border border-gray-100 bg-white py-1 text-[12px] shadow-lg dark:border-gray-800 dark:bg-gray-900"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(event) => event.stopPropagation()}
        >
          {contextMenu.view === 'actions' ? (
            <>
              <div className="truncate px-3 py-1.5 text-[11px] font-medium text-gray-400">{contextNode.name}</div>
              {contextNode.kind !== 'folder' && showReference && (
                <button
                  onClick={() => {
                    props.onAddReference(contextNode)
                    setContextMenu(null)
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <AtSign size={13} className="text-blue-500" /> {zh ? '加入 AI 对话' : 'Add to AI chat'}
                </button>
              )}
              {contextNode.kind === 'folder' && !readOnly && (
                <>
                  <button
                    onClick={() => createAndEdit(contextNode.id, () => props.onCreateFolder(contextNode.id))}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    <Folder size={13} className="text-gray-400" /> {zh ? '新建文件夹' : 'New folder'}
                  </button>
                  <button
                    onClick={() => createAndEdit(contextNode.id, () => props.onCreateDraft(contextNode.id, 'markdown'))}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    <FileTypeIcon type="markdown" size={13} className="flex-none" /> {zh ? '新建 Markdown' : 'New Markdown'}
                  </button>
                </>
              )}
              {(!readOnly || allowDelete) && <div className="my-1 border-t border-gray-100 dark:border-gray-800" />}
              {!readOnly && (
                <>
                  <button
                    onClick={() => setContextMenu((cur) => (cur ? { ...cur, view: 'move' } : cur))}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    <span>{zh ? '移动到...' : 'Move to...'}</span>
                    <ChevronRight size={13} className="text-gray-400" />
                  </button>
                  <button
                    onClick={() => startEdit(contextNode)}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    <Pencil size={13} className="text-gray-400" /> {zh ? '重命名' : 'Rename'}
                  </button>
                </>
              )}
              {allowDelete && (
                <button
                  onClick={() => {
                    setConfirmDeleteId(contextNode.id)
                    setContextMenu(null)
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 size={13} /> {zh ? '删除' : 'Delete'}
                </button>
              )}
            </>
          ) : (
            <>
              <button
                onClick={() => setContextMenu((cur) => (cur ? { ...cur, view: 'actions' } : cur))}
                className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                <ChevronRight size={13} className="rotate-180" /> {zh ? '移动到...' : 'Move to...'}
              </button>
              <div className="my-1 border-t border-gray-100 dark:border-gray-800" />
              {canMoveNode(nodes, contextNode.id, null) && (
                <button
                  onClick={() => requestMove(contextNode.id, null)}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <Folder size={13} className="text-gray-400" /> {zh ? '顶层' : 'Top level'}
                </button>
              )}
              <div className="max-h-[240px] overflow-y-auto">
                {moveTargets.map((folder) => (
                  <button
                    key={folder.id}
                    onClick={() => requestMove(contextNode.id, folder.id)}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    <Folder size={13} className="flex-none text-gray-400" />
                    <span className="truncate">{pathForNode(nodes, folder.id).join(' / ')}</span>
                  </button>
                ))}
              </div>
              {!canMoveNode(nodes, contextNode.id, null) && moveTargets.length === 0 && (
                <div className="px-3 py-2 text-[11px] text-gray-400">{zh ? '没有可选的目标文件夹。' : 'No destination folders available.'}</div>
              )}
            </>
          )}
        </div>
      )}

      {/* T5-D：删除确认迁共享 ConfirmDialog（危险样式，描述含节点名）。确认才调
          props.onDelete；ESC/overlay/取消键等所有关闭路径只关对话框，不触发删除。 */}
      <ConfirmDialog
        open={confirmDeleteId !== null}
        title={t('studio.fileTree.deleteConfirmTitle')}
        description={
          confirmDeleteId
            ? t('studio.fileTree.deleteConfirmDescription', { name: nodeById.get(confirmDeleteId)?.name ?? '' })
            : undefined
        }
        confirmLabel={t('studio.fileTree.deleteConfirmAction')}
        cancelLabel={t('common.cancel')}
        danger
        onConfirm={() => {
          if (confirmDeleteId) props.onDelete(confirmDeleteId)
          setConfirmDeleteId(null)
        }}
        onCancel={() => setConfirmDeleteId(null)}
      />

      <div className="flex flex-none items-center justify-between gap-2 border-t border-gray-100 px-3.5 py-2 text-[11px] text-gray-500 dark:border-gray-800">
        <span data-testid="studio-tree-totals">
          {fileCount} {zh ? '个文件' : fileCount === 1 ? 'file' : 'files'} · {folderCount} {zh ? '个文件夹' : folderCount === 1 ? 'folder' : 'folders'}
        </span>
        {props.footerAction}
      </div>
    </section>
  )
}
