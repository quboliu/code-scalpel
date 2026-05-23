'use client'

import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type SpaceContentResponse, type SpaceItem } from '@/lib/api'
import { editableTextKinds } from '../_lib/file-kind'

type SaveInput = {
    projectId: string
    filePath: string
    content: string
    revisionId?: string
}

export function useSpaceFile(projectId: string, selectedPath: string) {
    const queryClient = useQueryClient()

    const contentQuery = useQuery({
        queryKey: ['space-content', projectId, selectedPath],
        queryFn: () => api.space.content(projectId, selectedPath),
        enabled: !!selectedPath,
    })

    const [draft, setDraft] = useState('')

    useEffect(() => {
        if (!contentQuery.data) return
        setDraft(contentQuery.data.content)
    }, [contentQuery.data?.content])

    const revisionId = contentQuery.data?.revision?.id
    const item: SpaceItem | undefined = contentQuery.data?.item

    const isDirty = useMemo(() => {
        if (!contentQuery.data) return false
        return contentQuery.data.content !== draft
    }, [contentQuery.data?.content, draft])

    const isEditableText = useMemo(() => {
        return item?.file_kind ? editableTextKinds.includes(item.file_kind as (typeof editableTextKinds)[number]) : false
    }, [item?.file_kind])

    const saveMutation = useMutation({
        mutationFn: ({ projectId: id, filePath, content, revisionId: currentRevisionId }: SaveInput) =>
            api.space.updateContent(id, filePath, {
                content,
                base_revision_id: currentRevisionId,
                change_summary: '更新 Space 文件',
            }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['space-content', projectId, selectedPath] })
            void queryClient.invalidateQueries({ queryKey: ['space-tree', projectId] })
        },
    })

    const save = () => {
        if (!selectedPath || !item) {
            return Promise.resolve()
        }
        return saveMutation.mutateAsync({
            projectId,
            filePath: selectedPath,
            content: draft,
            revisionId,
        })
    }

    const saveWithoutEmptyGuard = () => {
        if (!selectedPath || !item) {
            return Promise.resolve()
        }
        return saveMutation.mutateAsync({
            projectId,
            filePath: selectedPath,
            content: draft,
            revisionId,
        })
    }

    useEffect(() => {
        if (!selectedPath || !item || !isEditableText || !isDirty || saveMutation.isPending) {
            return
        }

        const timer = window.setTimeout(() => {
            void save()
        }, 1500)

        return () => {
            window.clearTimeout(timer)
        }
    }, [draft, isDirty, isEditableText, selectedPath, item?.file_kind, saveMutation.isPending, save])

    return {
        item,
        contentData: contentQuery.data as SpaceContentResponse | undefined,
        isLoading: contentQuery.isLoading,
        error: contentQuery.error,
        draft,
        setDraft,
        isSaving: saveMutation.isPending,
        save,
        saveWithoutEmptyGuard,
        saveError: saveMutation.error,
        isDirty,
        revisionId,
        refreshContent: () => {
            void contentQuery.refetch()
        },
    }
}
