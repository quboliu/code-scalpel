'use client'

import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'
import { TagInput } from '@/components/doc-collection/TagInput'
import { AttachmentsDrawer } from '@/components/doc-collection/AttachmentsDrawer'

// Dynamically import the Plate editor to avoid SSR issues
const PlateDocEditor = dynamic(
    () => import('@/components/doc-collection/PlateEditor').then((m) => m.PlateDocEditor),
    { ssr: false, loading: () => <Skeleton className="h-[500px] rounded-lg" /> }
)

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export default function DocumentEditPage() {
    const { locale } = useI18n()
    const params = useParams()
    const collectionId = params.collectionId as string
    const documentId = params.documentId as string
    const queryClient = useQueryClient()
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
    const [titleDraft, setTitleDraft] = useState<string | null>(null)

    const documentQuery = useQuery({
        queryKey: ['document', documentId],
        queryFn: () => api.documents.get(documentId),
    })

    const collectionQuery = useQuery({
        queryKey: ['doc-collection', collectionId],
        queryFn: () => api.docCollections.get(collectionId),
    })

    const saveMutation = useMutation({
        mutationFn: (data: { title?: string; content?: unknown; markdown?: string; tags?: string[] }) =>
            api.documents.update(documentId, data),
        onSuccess: () => {
            setSaveStatus('saved')
            queryClient.invalidateQueries({ queryKey: ['doc-collection-documents', collectionId] })
            queryClient.invalidateQueries({ queryKey: ['doc-collection-tags', collectionId] })
            queryClient.invalidateQueries({ queryKey: ['document', documentId] })
            setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 2000)
        },
        onError: () => {
            setSaveStatus('error')
            toast.error(locale === 'zh' ? '保存失败' : 'Save failed')
        },
    })

    const handleEditorSave = useCallback(
        async (value: unknown, markdown: string) => {
            setSaveStatus('saving')
            await saveMutation.mutateAsync({ content: value, markdown })
        },
        [saveMutation]
    )

    const handleTitleBlur = useCallback(() => {
        if (titleDraft !== null && titleDraft !== documentQuery.data?.title && titleDraft.trim()) {
            setSaveStatus('saving')
            saveMutation.mutate({ title: titleDraft.trim() })
        }
        setTitleDraft(null)
    }, [titleDraft, documentQuery.data?.title, saveMutation])

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const initialValue = useMemo((): any => {
        const content = documentQuery.data?.content
        if (!content) return undefined
        if (Array.isArray(content)) return content
        if (typeof content === 'object' && content !== null && 'children' in (content as object)) {
            // Fallback for single-node shape — rare
            return [content]
        }
        return undefined
    }, [documentQuery.data?.content])

    if (documentQuery.isLoading) {
        return (
            <div className="space-y-4 p-6">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-9 w-80" />
                <Skeleton className="h-[500px] rounded-lg" />
            </div>
        )
    }

    if (!documentQuery.data) {
        return (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm font-medium text-destructive">
                {locale === 'zh' ? '文档未找到' : 'Document not found'}
            </div>
        )
    }

    const doc = documentQuery.data
    const collection = collectionQuery.data

    return (
        <div className="mx-auto max-w-4xl space-y-4 p-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Link href="/doc-collections" className="hover:text-foreground">
                        {locale === 'zh' ? '文档集' : 'Collections'}
                    </Link>
                    <span>/</span>
                    <Link href={`/doc-collections/${collectionId}`} className="flex items-center gap-1 hover:text-foreground">
                        <ArrowLeft className="h-3 w-3" />
                        {collection?.name || '...'}
                    </Link>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    {saveStatus === 'saving' && (
                        <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            {locale === 'zh' ? '保存中...' : 'Saving...'}
                        </>
                    )}
                    {saveStatus === 'saved' && (
                        <>
                            <Check className="h-3 w-3 text-green-500" />
                            {locale === 'zh' ? '已保存' : 'Saved'}
                        </>
                    )}
                    {saveStatus === 'error' && (
                        <span className="text-destructive">{locale === 'zh' ? '保存失败' : 'Save failed'}</span>
                    )}
                </div>
            </div>

            <input
                value={titleDraft !== null ? titleDraft : doc.title}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={handleTitleBlur}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault()
                        ;(e.target as HTMLInputElement).blur()
                    }
                }}
                placeholder={locale === 'zh' ? '无标题' : 'Untitled'}
                className="w-full border-none bg-transparent px-0 text-3xl font-bold text-foreground outline-none placeholder:text-muted-foreground/40"
            />

            <TagInput
                value={doc.tags || []}
                onChange={(tags) => {
                    setSaveStatus('saving')
                    saveMutation.mutate({ tags })
                }}
                placeholder={locale === 'zh' ? '新增标签，回车确认' : 'Add tag, press Enter'}
            />

            <PlateDocEditor
                key={doc.id}
                documentId={doc.id}
                initialValue={initialValue}
                markdown={doc.markdown}
                onSave={handleEditorSave}
            />

            <AttachmentsDrawer
                framework={doc.framework}
                attachments={doc.attachments}
                locale={locale}
            />
        </div>
    )
}
