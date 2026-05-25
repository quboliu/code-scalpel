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
    // task 202605242145-space-autosave-data-loss-fix:
    // Track which selectedPath's content we've mirrored into `draft`.
    // Until this matches the active selectedPath, the draft is "stale"
    // (initial '', or leftover from another file) and must not be
    // dirty-checked or auto-saved — otherwise the empty/stale initial
    // draft races the async contentData fetch and the auto-save effect
    // writes 0 bytes back to the server, clobbering the real content.
    // This is exactly how profile-card.md v10 was created at 0 bytes
    // (v9 = 11299 bytes, change_summary "更新 Space 文件" from this hook).
    const [draftSource, setDraftSource] = useState<string | null>(null)

    useEffect(() => {
        if (!contentQuery.data) return
        // Re-hydrate only when we haven't mirrored *this* selectedPath's
        // content yet. Subsequent refetches (after save) intentionally
        // skip this branch so they don't clobber the user's in-progress
        // edits — they already match `selectedPath` and the new server
        // content matches the draft they just saved.
        if (draftSource === selectedPath) return
        setDraft(contentQuery.data.content)
        setDraftSource(selectedPath)
    }, [contentQuery.data, selectedPath, draftSource])

    const revisionId = contentQuery.data?.revision?.id
    const item: SpaceItem | undefined = contentQuery.data?.item

    const isHydrated = draftSource === selectedPath

    const isDirty = useMemo(() => {
        if (!contentQuery.data) return false
        // Hydration guard: until `draft` actually mirrors this file's
        // server content, "draft !== content" is a lie (it's just the
        // stale initial '' vs the real text), and acting on it would
        // auto-save 0 bytes.
        if (!isHydrated) return false
        return contentQuery.data.content !== draft
    }, [contentQuery.data?.content, draft, isHydrated])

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
        // task 202605242145: never save before hydration completes —
        // `draft` here is still '' (the useState seed) and would write
        // 0 bytes over real server content.
        if (!isHydrated) {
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
        if (!isHydrated) {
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
