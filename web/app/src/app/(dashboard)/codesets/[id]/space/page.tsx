'use client'

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { ChevronDown, ChevronRight, FileImage, FileText, Folder, Plus, Save, Table2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { api, type SpaceContentResponse, type SpaceNode } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { GraphRenderer } from '@/components/graph-renderer'

const PROSE_CLASS = 'prose prose-sm dark:prose-invert max-w-none prose-pre:bg-muted prose-pre:text-foreground'

function flattenFiles(node?: SpaceNode): SpaceNode[] {
    if (!node) return []
    const out: SpaceNode[] = []
    const walk = (current: SpaceNode) => {
        if (current.type === 'file') out.push(current)
        current.children?.forEach(walk)
    }
    node.children?.forEach(walk)
    return out
}

function countRows(content: string) {
    if (!content.trim()) return 0
    return content.split(/\r?\n/).filter(Boolean).length
}

function parseCsv(content: string): string[][] {
    const rows: string[][] = []
    let row: string[] = []
    let cell = ''
    let quoted = false
    for (let i = 0; i < content.length; i++) {
        const ch = content[i]
        const next = content[i + 1]
        if (quoted) {
            if (ch === '"' && next === '"') {
                cell += '"'
                i++
            } else if (ch === '"') {
                quoted = false
            } else {
                cell += ch
            }
            continue
        }
        if (ch === '"') {
            quoted = true
        } else if (ch === ',') {
            row.push(cell)
            cell = ''
        } else if (ch === '\n') {
            row.push(cell)
            rows.push(row)
            row = []
            cell = ''
        } else if (ch !== '\r') {
            cell += ch
        }
    }
    row.push(cell)
    if (row.length > 1 || row[0] !== '') rows.push(row)
    return rows
}

function FileIcon({ node }: { node: SpaceNode }) {
    if (node.type === 'directory') return <Folder className="h-3.5 w-3.5 text-amber-500" />
    if (node.file_kind === 'csv') return <Table2 className="h-3.5 w-3.5 text-emerald-600" />
    if (node.file_kind === 'image' || node.file_kind === 'svg') return <FileImage className="h-3.5 w-3.5 text-sky-600" />
    return <FileText className="h-3.5 w-3.5 text-muted-foreground" />
}

function TreeNode({
    node,
    depth,
    selectedPath,
    expanded,
    onToggle,
    onSelect,
}: {
    node: SpaceNode
    depth: number
    selectedPath: string
    expanded: Set<string>
    onToggle: (path: string) => void
    onSelect: (path: string) => void
}) {
    const isDir = node.type === 'directory'
    const isOpen = expanded.has(node.path)
    const isSelected = selectedPath === node.path
    return (
        <div>
            <button
                type="button"
                onClick={() => isDir ? onToggle(node.path) : onSelect(node.path)}
                className={cn(
                    'flex h-8 w-full items-center gap-1.5 rounded px-2 text-left text-sm transition-colors',
                    isSelected ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
                style={{ paddingLeft: `${8 + depth * 14}px` }}
            >
                {isDir ? (
                    isOpen ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronRight className="h-3 w-3 shrink-0" />
                ) : (
                    <span className="w-3 shrink-0" />
                )}
                <FileIcon node={node} />
                <span className="min-w-0 truncate">{node.name}</span>
            </button>
            {isDir && isOpen && node.children?.map((child) => (
                <TreeNode
                    key={child.path}
                    node={child}
                    depth={depth + 1}
                    selectedPath={selectedPath}
                    expanded={expanded}
                    onToggle={onToggle}
                    onSelect={onSelect}
                />
            ))}
        </div>
    )
}

function CsvPreview({ content }: { content: string }) {
    const rows = useMemo(() => parseCsv(content).slice(0, 200), [content])
    if (rows.length === 0) {
        return <div className="p-6 text-sm text-muted-foreground">Empty CSV</div>
    }
    const [header, ...body] = rows
    return (
        <div className="overflow-auto">
            <table className="min-w-full border-collapse text-sm">
                <thead className="sticky top-0 bg-muted">
                    <tr>
                        {header.map((cell, index) => (
                            <th key={index} className="border-b border-r border-border px-3 py-2 text-left font-medium">
                                {cell || `Column ${index + 1}`}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {body.map((row, rowIndex) => (
                        <tr key={rowIndex} className="odd:bg-background even:bg-muted/30">
                            {header.map((_, cellIndex) => (
                                <td key={cellIndex} className="border-b border-r border-border px-3 py-2 align-top">
                                    {row[cellIndex] ?? ''}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

function Preview({ data }: { data?: SpaceContentResponse }) {
    if (!data) return <div className="p-6 text-sm text-muted-foreground">Select a Space file</div>
    const kind = data.item.file_kind
    if (kind === 'markdown') {
        return <MarkdownView markdown={data.content} className={PROSE_CLASS} />
    }
    if (kind === 'csv') {
        return <CsvPreview content={data.content} />
    }
    if (kind === 'graphviz') {
        return <GraphRenderer engine="graphviz" source={data.content} className="min-h-[420px]" />
    }
    if (kind === 'svg') {
        const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(data.content)}`
        return <img src={src} alt={data.item.name} className="max-h-full max-w-full" />
    }
    if (kind === 'image') {
        const mime = data.item.mime_type || (data.item.extension === '.png' ? 'image/png' : 'image/jpeg')
        const src = `data:${mime};base64,${data.content}`
        return (
            <div className="flex h-full min-h-[360px] items-center justify-center">
                <img src={src} alt={data.item.name} className="max-h-full max-w-full object-contain" />
            </div>
        )
    }
    return (
        <pre className="overflow-auto rounded-md bg-muted p-4 text-xs text-foreground">
            {data.content}
        </pre>
    )
}

export default function SpacePage() {
    const { locale } = useI18n()
    const params = useParams()
    const router = useRouter()
    const searchParams = useSearchParams()
    const queryClient = useQueryClient()
    const projectId = params.id as string
    const selectedPath = searchParams.get('path') || ''
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [draft, setDraft] = useState('')
    const uploadInputRef = useRef<HTMLInputElement | null>(null)

    const { data: treeData, isLoading: treeLoading } = useQuery({
        queryKey: ['space-tree', projectId],
        queryFn: () => api.space.tree(projectId),
        staleTime: 60_000,
    })

    const files = useMemo(() => flattenFiles(treeData?.root), [treeData])

    useEffect(() => {
        if (!treeData?.root.children) return
        const dirs = new Set<string>()
        const walk = (node: SpaceNode) => {
            if (node.type === 'directory') dirs.add(node.path)
            node.children?.forEach(walk)
        }
        treeData.root.children.forEach(walk)
        setExpanded(dirs)
    }, [treeData])

    useEffect(() => {
        if (selectedPath || files.length === 0) return
        const preferred = files.find((f) => f.path === 'profile-card.md') || files[0]
        router.replace(`/codesets/${projectId}/space?path=${encodeURIComponent(preferred.path)}`)
    }, [files, projectId, router, selectedPath])

    const { data: contentData, isLoading: contentLoading } = useQuery({
        queryKey: ['space-content', projectId, selectedPath],
        queryFn: () => api.space.content(projectId, selectedPath),
        enabled: !!selectedPath,
    })

    useEffect(() => {
        setDraft(contentData?.content || '')
    }, [contentData?.content])

    const createMutation = useMutation({
        mutationFn: (path: string) => api.space.createItem(projectId, {
            path,
            item_type: 'file',
            content: '',
            visibility: 'project',
            change_summary: locale === 'zh' ? '创建 Space 文件' : 'Create Space file',
        }),
        onSuccess: (created) => {
            queryClient.invalidateQueries({ queryKey: ['space-tree', projectId] })
            router.push(`/codesets/${projectId}/space?path=${encodeURIComponent(created.item.path)}`)
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : 'Create failed'),
    })

    const uploadMutation = useMutation({
        mutationFn: (file: File) => api.space.upload(projectId, file),
        onSuccess: (uploaded) => {
            queryClient.invalidateQueries({ queryKey: ['space-tree', projectId] })
            router.push(`/codesets/${projectId}/space?path=${encodeURIComponent(uploaded.item.path)}`)
            toast.success(locale === 'zh' ? '已上传' : 'Uploaded')
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : 'Upload failed'),
    })

    const saveMutation = useMutation({
        mutationFn: () => api.space.updateContent(projectId, selectedPath, {
            content: draft,
            base_revision_id: contentData?.revision?.id,
            change_summary: locale === 'zh' ? '编辑 Space 文件' : 'Edit Space file',
        }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['space-content', projectId, selectedPath] })
            queryClient.invalidateQueries({ queryKey: ['space-tree', projectId] })
            toast.success(locale === 'zh' ? '已保存' : 'Saved')
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
    })

    const editable = contentData?.item.file_kind === 'markdown' || contentData?.item.file_kind === 'csv'
    const dirty = !!contentData && draft !== contentData.content

    const createFile = (ext: 'md' | 'csv') => {
        const name = window.prompt(ext === 'md' ? 'notes.md' : 'data.csv')
        if (!name) return
        createMutation.mutate(name.endsWith(`.${ext}`) ? name : `${name}.${ext}`)
    }

    const onUploadChange = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        uploadMutation.mutate(file)
    }

    return (
        <div className="flex h-[calc(100vh-150px)] min-h-[560px] overflow-hidden border border-border bg-background">
            <aside className="flex w-72 shrink-0 flex-col border-r border-border">
                <div className="flex h-11 items-center justify-between border-b border-border px-3">
                    <div className="text-sm font-semibold">Space</div>
                    <div className="flex items-center gap-1">
                        <input
                            ref={uploadInputRef}
                            type="file"
                            className="hidden"
                            accept=".md,.markdown,.csv,.dot,.gv,.svg,.png,.jpg,.jpeg,text/markdown,text/csv,image/svg+xml,image/png,image/jpeg"
                            onChange={onUploadChange}
                        />
                        <Button size="icon" variant="ghost" title="Upload" onClick={() => uploadInputRef.current?.click()} isLoading={uploadMutation.isPending}>
                            <Upload className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" title="New Markdown" onClick={() => createFile('md')} isLoading={createMutation.isPending}>
                            <Plus className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" title="New CSV" onClick={() => createFile('csv')} isLoading={createMutation.isPending}>
                            <Table2 className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
                <div className="flex-1 overflow-auto p-2">
                    {treeLoading ? (
                        <div className="p-2 text-sm text-muted-foreground">Loading...</div>
                    ) : treeData?.root.children?.length ? (
                        treeData.root.children.map((node) => (
                            <TreeNode
                                key={node.path}
                                node={node}
                                depth={0}
                                selectedPath={selectedPath}
                                expanded={expanded}
                                onToggle={(path) => setExpanded((prev) => {
                                    const next = new Set(prev)
                                    next.has(path) ? next.delete(path) : next.add(path)
                                    return next
                                })}
                                onSelect={(path) => router.push(`/codesets/${projectId}/space?path=${encodeURIComponent(path)}`)}
                            />
                        ))
                    ) : (
                        <div className="p-2 text-sm text-muted-foreground">No Space files</div>
                    )}
                </div>
            </aside>

            <main className="flex min-w-0 flex-1 flex-col">
                <div className="flex h-11 items-center justify-between border-b border-border px-4">
                    <div className="min-w-0 truncate text-sm font-medium">
                        {contentData?.item.path || selectedPath || 'Space'}
                    </div>
                    {editable && (
                        <Button size="sm" onClick={() => saveMutation.mutate()} isLoading={saveMutation.isPending} disabled={!dirty}>
                            <Save className="mr-1.5 h-3.5 w-3.5" />
                            {locale === 'zh' ? '保存' : 'Save'}
                        </Button>
                    )}
                </div>

                <div className="grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-2">
                    <section className="min-h-0 overflow-auto border-r border-border p-4">
                        {contentLoading ? (
                            <div className="text-sm text-muted-foreground">Loading...</div>
                        ) : editable ? (
                            <Textarea
                                value={draft}
                                onChange={(e) => setDraft(e.target.value)}
                                className="h-full min-h-[480px] resize-none border-0 bg-muted/40 font-mono text-xs focus-visible:ring-0 focus-visible:ring-offset-0"
                                spellCheck={false}
                            />
                        ) : (
                            <Preview data={contentData} />
                        )}
                    </section>
                    <section className="min-h-0 overflow-auto p-5">
                        <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
                            <span>{locale === 'zh' ? '预览' : 'Preview'}</span>
                            {contentData && <span>{contentData.line_count || countRows(contentData.content)} lines</span>}
                        </div>
                        <Preview data={contentData} />
                    </section>
                </div>
            </main>
        </div>
    )
}
