'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type SpaceNode, type SpaceTreeResponse } from '@/lib/api'
import {
    getBaseName,
    getParentPath,
    isMoveValid,
    joinPathWithName,
    getSafeFileName,
} from '../_lib/path'

export function flattenFiles(root?: SpaceNode): SpaceNode[] {
    if (!root) return []
    const out: SpaceNode[] = []
    const walk = (node: SpaceNode) => {
        if (node.type === 'file') out.push(node)
        node.children?.forEach(walk)
    }
    root.children?.forEach(walk)
    return out
}

function walkDirectories(node: SpaceNode | undefined, result: Set<string>) {
    if (!node) return
    if (!node.path) {
        node.children?.forEach((child) => walkDirectories(child, result))
        return
    }
    if (node.type === 'directory') {
        result.add(node.path)
        node.children?.forEach((child) => walkDirectories(child, result))
    }
}

function sanitizeName(name: string): string {
    return getSafeFileName(name).replace(/[\\/]/g, '').trim()
}

export function useSpaceTree() {
    const params = useParams()
    const projectId = (params.id as string) || ''
    const queryClient = useQueryClient()
    const [expanded, setExpanded] = useState<Set<string>>(new Set())

    const treeQuery = useQuery({
        queryKey: ['space-tree', projectId],
        queryFn: () => api.space.tree(projectId),
        staleTime: 60_000,
        enabled: !!projectId,
    })

    const files = useMemo(() => flattenFiles(treeQuery.data?.root), [treeQuery.data?.root])
    const treeData = treeQuery.data as SpaceTreeResponse | undefined

    const defaultPath = useMemo(() => {
        if (!files.length) return ''
        return files.find((item) => item.name === 'profile-card.md')?.path ?? files[0]?.path ?? ''
    }, [files])

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: ['space-tree', projectId] })
    }

    const refreshWithContent = () => {
        void queryClient.invalidateQueries({ queryKey: ['space-tree', projectId] })
        void queryClient.invalidateQueries({ queryKey: ['space-content'] })
    }

    useEffect(() => {
        if (!treeData?.root?.children?.length) {
            setExpanded(new Set())
            return
        }
        const next = new Set<string>()
        walkDirectories(treeData.root, next)
        setExpanded(next)
    }, [treeData?.root])

    const findNode = (path: string, node: SpaceNode = treeData?.root as SpaceNode): SpaceNode | null => {
        if (!node || !path) return null
        if (node.path === path) return node
        for (const child of node.children ?? []) {
            const found = findNode(path, child)
            if (found) return found
        }
        return null
    }

    const toggle = (path: string) => {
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

    const setDirectoryExpanded = (path: string, open: boolean) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            if (open) next.add(path)
            else next.delete(path)
            return next
        })
    }

    const createDirectoryMutation = useMutation({
        mutationFn: async (input: { parentPath: string; name: string }) => {
            const name = sanitizeName(input.name)
            if (!name) {
                throw new Error('目录名不能为空')
            }
            const toPath = joinPathWithName(input.parentPath, name)
            await api.space.createItem(projectId, {
                path: toPath,
                item_type: 'directory',
            })
            return { path: toPath }
        },
        onSuccess: () => {
            refresh()
        },
    })

    const createFileMutation = useMutation({
        mutationFn: async (input: { parentPath: string; name: string; content?: string }) => {
            const name = sanitizeName(input.name)
            if (!name) {
                throw new Error('文件名不能为空')
            }
            const toPath = joinPathWithName(input.parentPath, name)
            await api.space.createItem(projectId, {
                path: toPath,
                item_type: 'file',
                content: input.content ?? '',
                visibility: 'project',
            })
            return { path: toPath }
        },
        onSuccess: () => {
            refresh()
        },
    })

    const deleteItemMutation = useMutation({
        mutationFn: async (input: { path: string; expectedRevisionId?: string }) => {
            await api.space.delete(projectId, input.path, input.expectedRevisionId)
            return { path: input.path }
        },
        onSuccess: () => {
            refresh()
        },
    })

    const renameItemMutation = useMutation({
        mutationFn: async (input: {
            fromPath: string
            toPath: string
            expectedRevisionId?: string
            overwrite?: boolean
            dryRun?: boolean
        }) => {
            const fromPath = input.fromPath.trim()
            const toPath = input.toPath.trim()
            if (!fromPath || !toPath) {
                throw new Error('路径不能为空')
            }
            if (fromPath === toPath) {
                throw new Error('目标路径与源路径重复')
            }
            return api.space.rename(projectId, fromPath, toPath, input.expectedRevisionId)
        },
        onSuccess: () => {
            refresh()
        },
    })

    const createDirectory = async (parentPath: string, name: string) =>
        createDirectoryMutation.mutateAsync({ parentPath, name })

    const createFile = async (parentPath: string, name: string, content = '') =>
        createFileMutation.mutateAsync({ parentPath, name, content })

    const deleteItem = async (path: string, expectedRevisionId?: string) =>
        deleteItemMutation.mutateAsync({ path, expectedRevisionId })

    const renameItem = async ({
        fromPath,
        toName,
        toPath,
        expectedRevisionId,
    }: {
        fromPath: string
        toName?: string
        toPath?: string
        expectedRevisionId?: string
    }) => {
        if (!toPath) {
            if (!toName) {
                throw new Error('目标名称不能为空')
            }
            const parent = getParentPath(fromPath)
            const name = sanitizeName(toName)
            const target = joinPathWithName(parent, name)
            if (!target) {
                throw new Error('非法目标路径')
            }
            return renameItemMutation.mutateAsync({ fromPath, toPath: target, expectedRevisionId })
        }

        return renameItemMutation.mutateAsync({ fromPath, toPath, expectedRevisionId })
    }

    const moveItem = async ({
        fromPath,
        toParentPath,
        expectedRevisionId,
    }: {
        fromPath: string
        toParentPath: string
        expectedRevisionId?: string
    }) => {
        if (!isMoveValid(fromPath, toParentPath)) {
            throw new Error('不允许移动到自身或子目录')
        }
        const baseName = getBaseName(fromPath)
        if (!baseName) {
            throw new Error('非法源路径')
        }
        const target = joinPathWithName(toParentPath, baseName)
        if (!target) {
            throw new Error('非法目标路径')
        }
        return renameItemMutation.mutateAsync({ fromPath, toPath: target, expectedRevisionId })
    }

    return {
        projectId,
        treeData,
        treeLoading: treeQuery.isLoading,
        treeError: treeQuery.error,
        files,
        expanded,
        setExpanded,
        setDirectoryExpanded,
        toggleDirectoryExpanded: toggle,
        refreshTree: refresh,
        refreshTreeAndContent: refreshWithContent,
        defaultPath,
        findNode,
        createDirectory,
        createFile,
        deleteItem,
        renameItem,
        moveItem,
        mutationBusy:
            createDirectoryMutation.isPending ||
            createFileMutation.isPending ||
            deleteItemMutation.isPending ||
            renameItemMutation.isPending,
        createDirectoryError: createDirectoryMutation.error ?? createFileMutation.error ?? deleteItemMutation.error ?? renameItemMutation.error,
    }
}
