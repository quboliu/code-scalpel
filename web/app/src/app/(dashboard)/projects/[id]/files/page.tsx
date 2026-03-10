'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ChevronDown, ChevronRight, FileText, Folder, Search } from 'lucide-react'
import { api, type FileNode } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'

function nodeMatchesFilter(node: FileNode, filter: string): boolean {
    if (!filter) return true
    const target = filter.toLowerCase()
    if (node.name.toLowerCase().includes(target)) return true
    if (node.children && node.children.length > 0) {
        return node.children.some((child) => nodeMatchesFilter(child, filter))
    }
    return false
}

export default function FileBrowserPage() {
    const { t } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [selectedPath, setSelectedPath] = useState<string | null>(null)
    const [filter, setFilter] = useState('')

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const {
        data: treeData,
        isLoading: treeLoading,
        error: treeError,
    } = useQuery({
        queryKey: ['file-tree', projectId],
        queryFn: () => api.files.tree(projectId),
    })

    const {
        data: contentData,
        isLoading: contentLoading,
        error: contentError,
    } = useQuery({
        queryKey: ['file-content', projectId, selectedPath],
        queryFn: () => api.files.content(projectId, selectedPath || ''),
        enabled: !!selectedPath,
    })

    useEffect(() => {
        if (!treeData?.root?.children) return
        const next = new Set<string>()
        treeData.root.children.forEach((child) => {
            if (child.type === 'dir') next.add(child.path)
        })
        setExpanded(next)
    }, [treeData])

    const visibleRoot = useMemo(() => {
        if (!treeData?.root) return null
        if (!filter) return treeData.root

        const filterNode = (node: FileNode): FileNode | null => {
            if (!nodeMatchesFilter(node, filter)) return null
            if (!node.children?.length) return node
            const filteredChildren = node.children
                .map(filterNode)
                .filter((child): child is FileNode => child !== null)
            return { ...node, children: filteredChildren }
        }

        return filterNode(treeData.root)
    }, [treeData, filter])

    const toggleExpand = (path: string) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            if (next.has(path)) next.delete(path)
            else next.add(path)
            return next
        })
    }

    const renderNode = (node: FileNode, depth: number) => {
        if (!nodeMatchesFilter(node, filter)) return null
        const isDir = node.type === 'dir'
        const isExpanded = filter ? true : expanded.has(node.path)

        return (
            <div key={node.path || `${node.name}-${depth}`}>
                <button
                    type="button"
                    className={`flex w-full items-center gap-2 rounded-lg py-1.5 text-left text-sm ${
                        selectedPath === node.path ? 'bg-primary-100 text-primary-800' : 'hover:bg-slate-100'
                    }`}
                    style={{ paddingLeft: `${depth * 14 + 8}px` }}
                    onClick={() => {
                        if (isDir) toggleExpand(node.path)
                        else setSelectedPath(node.path)
                    }}
                >
                    {isDir ? (
                        isExpanded ? <ChevronDown className="h-4 w-4 text-slate-500" /> : <ChevronRight className="h-4 w-4 text-slate-500" />
                    ) : (
                        <span className="w-4" />
                    )}
                    {isDir ? <Folder className="h-4 w-4 text-amber-600" /> : <FileText className="h-4 w-4 text-slate-500" />}
                    <span className="truncate">{node.name}</span>
                </button>

                {isDir && isExpanded && node.children?.length ? (
                    <div>{node.children.map((child) => renderNode(child, depth + 1))}</div>
                ) : null}
            </div>
        )
    }

    return (
        <div className="flex flex-1 flex-col">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                    <Link
                        href={`/projects/${projectId}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.09em] text-slate-500 hover:text-slate-700"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        {t('common.backToProject')}
                    </Link>
                    <h1 className="app-title mt-2">{t('files.title')}</h1>
                    <p className="app-subtitle mt-1">{project?.name ? t('files.subtitleProject', { project: project.name }) : t('files.subtitleFallback')}</p>
                </div>
                <Link href={`/projects/${projectId}/graph`}>
                    <Button variant="outline">{t('common.openGraph')}</Button>
                </Link>
            </div>

            <div className="grid flex-1 gap-3 lg:grid-cols-[330px_minmax(0,1fr)]">
                <Card className="min-h-[520px]">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base">{t('files.tree')}</CardTitle>
                        <label className="mt-2 flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2">
                            <Search className="h-4 w-4 text-slate-500" />
                            <input
                                type="text"
                                className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
                                placeholder={t('files.filterPlaceholder')}
                                value={filter}
                                onChange={(e) => setFilter(e.target.value)}
                            />
                        </label>
                        {treeData ? (
                            <p className="text-xs text-slate-500">
                                {treeData.total_files} files · {treeData.total_dirs} directories
                            </p>
                        ) : null}
                    </CardHeader>
                    <CardContent className="pt-0">
                        {treeLoading ? (
                            <p className="text-sm text-slate-500">{t('files.loadingTree')}</p>
                        ) : treeError ? (
                            <p className="text-sm font-semibold text-red-700">{t('files.treeLoadError')}</p>
                        ) : visibleRoot?.children?.length ? (
                            <div className="max-h-[70vh] overflow-auto pr-1">
                                {visibleRoot.children.map((child) => renderNode(child, 0))}
                            </div>
                        ) : (
                            <p className="text-sm text-slate-500">{t('files.noFiles')}</p>
                        )}
                    </CardContent>
                </Card>

                <Card className="min-h-[520px]">
                    <CardHeader>
                        <CardTitle className="text-base">{t('files.preview')}</CardTitle>
                        <p className="mono truncate text-xs text-slate-500">{selectedPath || t('files.selectHint')}</p>
                    </CardHeader>
                    <CardContent>
                        {!selectedPath ? (
                            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">
                                {t('files.pickFile')}
                            </div>
                        ) : contentLoading ? (
                            <p className="text-sm text-slate-500">{t('files.loadingContent')}</p>
                        ) : contentError ? (
                            <p className="text-sm font-semibold text-red-700">{t('files.contentLoadError')}</p>
                        ) : contentData ? (
                            <div>
                                <div className="mb-3 flex flex-wrap gap-3 text-xs font-semibold text-slate-500">
                                    <span>{t('files.size')}: {contentData.size} bytes</span>
                                    <span>{t('files.encoding')}: {contentData.encoding}</span>
                                    {contentData.truncated && <span className="text-amber-700">{t('files.truncated')}</span>}
                                    {contentData.is_binary && <span className="text-slate-700">{t('files.binary')}</span>}
                                </div>

                                {contentData.is_binary ? (
                                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
                                        {t('files.binaryHint')}
                                    </div>
                                ) : (
                                    <pre className="mono max-h-[70vh] overflow-auto rounded-xl border border-slate-300 bg-slate-950 p-4 text-[12px] leading-5 text-slate-100">
                                        {contentData.content}
                                    </pre>
                                )}
                            </div>
                        ) : (
                            <p className="text-sm text-slate-500">{t('files.noContent')}</p>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
