'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, FileText, Folder, ChevronDown, ChevronRight } from 'lucide-react'
import { api, type FileNode } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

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
        if (!treeData?.root) return
        if (treeData.root.children && treeData.root.children.length > 0) {
            const next = new Set<string>()
            treeData.root.children.forEach((child) => {
                if (child.type === 'dir') {
                    next.add(child.path)
                }
            })
            setExpanded(next)
        }
    }, [treeData])

    const visibleRoot = useMemo(() => {
        if (!treeData?.root) return null
        if (!filter) return treeData.root

        const filterNode = (node: FileNode): FileNode | null => {
            if (!nodeMatchesFilter(node, filter)) return null
            if (node.children && node.children.length > 0) {
                const filteredChildren = node.children
                    .map(filterNode)
                    .filter((child): child is FileNode => child !== null)
                return { ...node, children: filteredChildren }
            }
            return node
        }

        return filterNode(treeData.root)
    }, [treeData, filter])

    const toggleExpand = (path: string) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            if (next.has(path)) {
                next.delete(path)
            } else {
                next.add(path)
            }
            return next
        })
    }

    const renderNode = (node: FileNode, depth: number) => {
        if (!nodeMatchesFilter(node, filter)) return null
        const isDir = node.type === 'dir'
        const isExpanded = filter ? true : expanded.has(node.path)
        const indent = { paddingLeft: `${depth * 16}px` }

        return (
            <div key={node.path || `${node.name}-${depth}`}>
                <div
                    className={`flex items-center gap-2 py-1.5 rounded-md cursor-pointer ${
                        selectedPath === node.path ? 'bg-primary-50 text-primary-700' : 'hover:bg-gray-50'
                    }`}
                    style={indent}
                    onClick={() => {
                        if (isDir) {
                            toggleExpand(node.path)
                        } else {
                            setSelectedPath(node.path)
                        }
                    }}
                >
                    {isDir ? (
                        isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-gray-500" />
                        ) : (
                            <ChevronRight className="h-4 w-4 text-gray-500" />
                        )
                    ) : (
                        <span className="w-4" />
                    )}
                    {isDir ? (
                        <Folder className="h-4 w-4 text-amber-500" />
                    ) : (
                        <FileText className="h-4 w-4 text-gray-500" />
                    )}
                    <span className="text-sm truncate">{node.name}</span>
                </div>
                {isDir && isExpanded && node.children && node.children.length > 0 && (
                    <div>
                        {node.children.map((child) => renderNode(child, depth + 1))}
                    </div>
                )}
            </div>
        )
    }

    return (
        <div>
            <div className="mb-6">
                <Link
                    href={`/projects/${projectId}`}
                    className="text-sm text-gray-600 hover:text-gray-900 flex items-center"
                >
                    <ArrowLeft className="h-4 w-4 mr-1" />
                    Back to Project
                </Link>
            </div>

            <div className="mb-6 flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">File Browser</h1>
                    <p className="text-sm text-gray-600 mt-1">
                        {project?.name ? `Browse ${project.name} source files` : 'Browse uploaded source files'}
                    </p>
                </div>
                <Link href={`/projects/${projectId}/graph`}>
                    <Button variant="outline">View Graph</Button>
                </Link>
            </div>

            <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
                <Card className="h-full">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base">Repository</CardTitle>
                        <div className="mt-3">
                            <Input
                                placeholder="Filter files"
                                value={filter}
                                onChange={(e) => setFilter(e.target.value)}
                            />
                        </div>
                        {treeData && (
                            <p className="text-xs text-gray-500 mt-2">
                                {treeData.total_files} files · {treeData.total_dirs} folders
                            </p>
                        )}
                    </CardHeader>
                    <CardContent className="pt-0">
                        {treeLoading ? (
                            <p className="text-sm text-gray-500">Loading files…</p>
                        ) : treeError ? (
                            <p className="text-sm text-red-600">Failed to load files</p>
                        ) : visibleRoot?.children && visibleRoot.children.length > 0 ? (
                            <div className="max-h-[70vh] overflow-auto pr-2">
                                {visibleRoot.children.map((child) => renderNode(child, 0))}
                            </div>
                        ) : (
                            <p className="text-sm text-gray-500">No files found.</p>
                        )}
                    </CardContent>
                </Card>

                <Card className="h-full">
                    <CardHeader>
                        <CardTitle className="text-base">File Preview</CardTitle>
                        {selectedPath && (
                            <p className="text-xs text-gray-500 mt-1">{selectedPath}</p>
                        )}
                    </CardHeader>
                    <CardContent>
                        {!selectedPath ? (
                            <div className="text-sm text-gray-500">
                                Select a file from the tree to preview its contents.
                            </div>
                        ) : contentLoading ? (
                            <p className="text-sm text-gray-500">Loading content…</p>
                        ) : contentError ? (
                            <p className="text-sm text-red-600">Failed to load file content</p>
                        ) : contentData ? (
                            <div>
                                <div className="text-xs text-gray-500 mb-3 flex flex-wrap gap-3">
                                    <span>Size: {contentData.size} bytes</span>
                                    <span>Encoding: {contentData.encoding}</span>
                                    {contentData.truncated && <span>Preview truncated</span>}
                                    {contentData.is_binary && <span>Binary file</span>}
                                </div>
                                {contentData.is_binary ? (
                                    <div className="text-sm text-gray-500">
                                        This file is binary and cannot be previewed.
                                    </div>
                                ) : (
                                    <pre className="text-xs whitespace-pre-wrap bg-gray-900 text-gray-100 rounded-lg p-4 max-h-[70vh] overflow-auto">
                                        {contentData.content}
                                    </pre>
                                )}
                            </div>
                        ) : (
                            <p className="text-sm text-gray-500">No content available.</p>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
