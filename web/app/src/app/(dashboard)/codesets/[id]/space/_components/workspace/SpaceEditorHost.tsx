'use client'

import { forwardRef, useImperativeHandle, useRef } from 'react'
import { CodeEditorPanel } from '@/app/(dashboard)/workbench/draw/components/CodeEditorPanel'
import { SpaceFileKind } from '../../_lib/file-kind'

import { CsvEditor } from '../editors/CsvEditor'
import { DiagramEditor } from '../editors/DiagramEditor'
import { ImageViewer } from '../editors/ImageViewer'
import { MarkdownEditor, type MarkdownEditorHandle } from '../editors/MarkdownEditor'
import type { SpaceCollabHandle } from '../../_hooks/use-space-collab'

interface SpaceFileState {
    contentData?: {
        content: string
        revision?: { id?: string }
    }
    item?: {
        id?: string
        file_kind?: SpaceFileKind
        mime_type?: string
        extension?: string
        name?: string
    }
    isLoading: boolean
    error?: unknown
    draft: string
    setDraft: (value: string) => void
}

interface SpaceEditorHostProps {
    projectId: string
    path: string
    fileKind: SpaceFileKind
    fileState: SpaceFileState
    markdownMode: 'split' | 'live' | 'read'
    csvMode: 'text' | 'grid'
    collab?: SpaceCollabHandle
    headingIdPrefix: string
}

export const SpaceEditorHost = forwardRef<MarkdownEditorHandle, SpaceEditorHostProps>(function SpaceEditorHost({
    projectId,
    path,
    fileKind,
    fileState,
    markdownMode,
    csvMode,
    collab,
    headingIdPrefix,
}, ref) {
    const markdownEditorRef = useRef<MarkdownEditorHandle | null>(null)
    const content = fileState.contentData?.content ?? ''
    const draft = fileState.draft
    const item = fileState.item

    useImperativeHandle(ref, () => ({
        get scrollContainer() {
            return markdownEditorRef.current?.scrollContainer ?? null
        },
    }), [])

    if (fileKind === 'markdown') {
        return (
            <MarkdownEditor
                ref={markdownEditorRef}
                projectId={projectId}
                path={path}
                content={content}
                draft={draft}
                setDraft={fileState.setDraft}
                mode={markdownMode}
                collab={collab}
                // task 202605241200-space-ux-polish (post-review): MarkdownEditor
                // gates the Live Plate mount on isLoading so async fetch
                // races can't clobber user input — see the comment in
                // MarkdownEditor.tsx for the full reasoning.
                isLoading={fileState.isLoading}
                // task 202605242145-space-autosave-data-loss-fix: pass server
                // revision id so Live editor remounts on hydration / revision
                // change (Plate v48 usePlateEditor({value}) is mount-only).
                revisionId={fileState.contentData?.revision?.id}
                headingIdPrefix={headingIdPrefix}
            />
        )
    }

    if (fileKind === 'csv') {
        // key={path} 强制切文件时 remount CsvGrid：
        // 避免 200ms debounce 窗口内 pendingFlushRef=true 拦截新 path 的 draft，
        // 又把旧文件序列化结果写到新文件（agy review 2025-05 抓到的竞态）。
        return <CsvEditor key={path} draft={draft} setDraft={fileState.setDraft} mode={csvMode} />
    }

    if (fileKind === 'drawio' || fileKind === 'excalidraw' || fileKind === 'd2' || fileKind === 'graphviz') {
        // task 202605241200-space-ux-polish: graphviz was previously a raw
        // source editor (CodeEditorPanel) — users got DOT text but never the
        // rendered graph. Route it through DiagramEditor like d2 so the
        // canvas (via @hpcc-js/wasm-graphviz adapter) becomes the default
        // view, with source one click away.
        return (
            <DiagramEditor
                projectId={projectId}
                path={path}
                fileKind={fileKind}
                content={content}
                draft={draft}
                setDraft={fileState.setDraft}
                itemId={item?.id}
            />
        )
    }

    if (fileKind === 'image' || fileKind === 'svg') {
        return (
            <ImageViewer
                fileKind={fileKind}
                mimeType={item?.mime_type}
                extension={item?.extension}
                content={content}
                name={item?.name ?? path}
            />
        )
    }

    return <pre className='p-4 text-xs'>{content}</pre>
})
