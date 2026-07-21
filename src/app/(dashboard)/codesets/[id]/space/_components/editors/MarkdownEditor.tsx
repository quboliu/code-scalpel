'use client'

import dynamic from 'next/dynamic'
import type React from 'react'
import { forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { Plate, PlateContent, usePlateEditor } from '@udecode/plate-core/react'

import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import {
    MARKDOWN_SOURCE_FONT_SIZE,
    MARKDOWN_SOURCE_LINE_HEIGHT,
    MARKDOWN_TEXT_FONT,
    markdownEditorSurfaceClassName,
} from '@/components/doc-collection/markdown-surface'

import {
    MARKDOWN_EDITOR_PLUGINS,
    createSpacePlateEditor,
    parseMarkdownToValue,
    valueToMarkdown,
} from '../../_lib/markdown'
import { MARKDOWN_COMPONENTS, SPACE_HEADING_PREFIX } from '../../_lib/markdown-components'
import type { SpaceCollabHandle } from '../../_hooks/use-space-collab'

const MonacoEditor = dynamic(() => import('@monaco-editor/react').then((m) => m.default), { ssr: false })

const MONACO_OPTIONS = {
    fontFamily: MARKDOWN_TEXT_FONT,
    fontSize: MARKDOWN_SOURCE_FONT_SIZE,
    lineHeight: MARKDOWN_SOURCE_LINE_HEIGHT,
    fontWeight: '400',
    minimap: {
        enabled: false,
    },
    scrollBeyondLastLine: false,
    wordWrap: 'on',
    tabSize: 2,
    automaticLayout: true,
} as const

interface Props {
    projectId: string
    path: string
    content: string
    draft: string
    setDraft: (next: string) => void
    mode: 'split' | 'live' | 'read'
    readOnly?: boolean
    collab?: SpaceCollabHandle
    // task 202605241200-space-ux-polish (post-review): parent must signal
    // when the async fetch for the file's content is still in flight so the
    // Live editor doesn't mount with an empty initial value and then either
    //   (a) silently lose the user's keystrokes when content arrives + we
    //       remount on key change, or
    //   (b) display a permanently blank document if remount never fires.
    // Wired in by the host from the file fetch's isLoading (originally
    // SpaceEditorHost + use-space-file; that host has since been removed).
    isLoading?: boolean
    // task 202605242145-space-autosave-data-loss-fix: server-side revision id
    // is used as part of the MarkdownLiveBody remount key. Plate v48's
    // `usePlateEditor({value})` only honors value at mount; if the same
    // file's content swaps from empty → real (or vice versa) under the
    // same path key, Plate keeps showing the original mount snapshot.
    // Keying on `path::revisionId` makes Plate remount exactly when the
    // server-known revision changes — including the initial hydration
    // (empty → first revision) which is what fixed the "default Live
    // is blank" symptom.
    revisionId?: string
    headingIdPrefix?: string
}

export interface MarkdownEditorHandle {
    scrollContainer: HTMLDivElement | null
}

// 保留最小必要样式：容器布局与编辑光标处理；其余由 HF Markdown 主题接管。
// task 202605242300-space-editor-padding-control: 水平 padding 改用
// CSS variable `--space-editor-pad-x`：若宿主提供该变量则生效，否则回退
// 默认 12px（原写入方 SpaceShell/EditorPaddingControl 已随旧壳删除）。
// 垂直 padding 仍保留 Tailwind py-1（用户没要求动 vertical）。
const PLATE_STYLES = 'plate-editor min-h-[480px] w-full py-1 outline-none'
const EDITOR_PAD_X_STYLE: React.CSSProperties = {
    paddingInline: 'var(--space-editor-pad-x, 12px)',
}

function CollabBadge({ collab }: { collab?: SpaceCollabHandle }) {
    if (!collab || collab.status === 'disabled') return null

    const hasProvider = Boolean(collab.provider)
    const label = hasProvider
        ? `👥 ${collab.peers.length} peers connected`
        : collab.status === 'error'
            ? '协作连接失败'
            : '协作连接中'

    return (
        <div className="pointer-events-none absolute right-3 top-3 z-10 rounded border border-border bg-background/95 px-2 py-1 text-xs text-muted-foreground shadow-sm">
            {label}
        </div>
    )
}

/**
 * Live (WYSIWYG) editor. Isolated as its own component so we can drive
 * re-initialisation purely via React `key`, with no manual editor.children
 * mutation. The parent supplies `key={path}` so each file gets a fresh
 * `usePlateEditor({ value })` call — Plate sees the parsed Slate tree at
 * mount and renders it, instead of staying stuck at its default empty value.
 *
 * Why not the previous shape (useRef + `editor.children = parse(...)`):
 *   Direct mutation of `editor.children` bypasses Slate's controlled-update
 *   flow, so the React subtree never re-renders. Combined with empty-default
 *   editor state, the visible result was either an empty editor or
 *   (when the fallback paragraph caught a deserialize failure) the raw
 *   markdown source painted as plain text. Going through `usePlateEditor`'s
 *   `value` config is the documented way to seed initial content in Plate
 *   0.48; remount-on-key is the documented way to switch documents.
 */
const MarkdownLiveBody = forwardRef<HTMLDivElement, {
    initialMarkdown: string
    onMarkdownChange: (md: string) => void
    readOnly?: boolean
    collab?: SpaceCollabHandle
}>(function MarkdownLiveBody({
    initialMarkdown,
    onMarkdownChange,
    readOnly = false,
    collab,
}, ref) {
    // Compute the initial Slate Value once per mount. The deserialise needs
    // an editor; spinning a throwaway one is cheap and decouples it from
    // the live editor instance (avoids ordering issues with usePlateEditor).
    const initialValue = useMemo(() => {
        const tempEditor = createSpacePlateEditor()
        return parseMarkdownToValue(tempEditor, initialMarkdown)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []) // mount only — outer `key` causes a fresh mount on file/revision change

    const editor = usePlateEditor({
        plugins: MARKDOWN_EDITOR_PLUGINS,
        components: MARKDOWN_COMPONENTS,
        value: initialValue,
    })

    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current)
        }
    }, [])

    return (
        <div ref={ref} className={markdownEditorSurfaceClassName('relative h-full overflow-auto bg-background')}>
            <CollabBadge collab={collab} />
            <div className="markdown-reading-view">
                <div className="markdown-preview-view markdown-rendered">
                    <Plate
                        editor={editor}
                        readOnly={readOnly}
                        onChange={({ value }) => {
                            if (timerRef.current) clearTimeout(timerRef.current)
                            timerRef.current = setTimeout(() => {
                                const md = valueToMarkdown(editor, value)
                                onMarkdownChange(md)
                            }, 800)
                        }}
                    >
                        <PlateContent
                            placeholder="开始编写..."
                            className={PLATE_STYLES}
                            style={EDITOR_PAD_X_STYLE}
                        />
                    </Plate>
                </div>
            </div>
        </div>
    )
})

export const MarkdownEditor = memo(forwardRef<MarkdownEditorHandle, Props>(function MarkdownEditor({
    path,
    content,
    draft,
    setDraft,
    mode,
    readOnly,
    collab,
    isLoading,
    revisionId,
    headingIdPrefix = SPACE_HEADING_PREFIX,
}, ref) {
    const readContainerRef = useRef<HTMLDivElement | null>(null)
    const liveContainerRef = useRef<HTMLDivElement | null>(null)
    const splitPreviewContainerRef = useRef<HTMLDivElement | null>(null)

    useImperativeHandle(ref, () => ({
        get scrollContainer() {
            if (mode === 'read') return readContainerRef.current
            if (mode === 'live') return liveContainerRef.current
            return splitPreviewContainerRef.current
        },
    }), [mode])

    if (mode === 'read') {
        // task 202605242300-space-editor-padding-control: Read mode now
        // uses the same markdown-fullwidth as Live/Split (user feedback:
        // "Live 和 Read 不应不一致") and the same `--space-editor-pad-x`
        // CSS variable so the toolbar slider tunes all three modes
        // uniformly. The old centered max-w-3xl column has been dropped
        // — users who want a narrow reading column can crank the slider
        // up themselves (40px+ visually approximates the old centered
        // column on common laptop widths).
        return (
            <div ref={readContainerRef} className="relative h-full overflow-auto bg-background">
                <CollabBadge collab={collab} />
                <MarkdownView
                    markdown={content}
                    headingAnchors
                    headingIdPrefix={headingIdPrefix}
                    fullWidth
                    className="py-1"
                    bodyStyle={EDITOR_PAD_X_STYLE}
                />
            </div>
        )
    }

    if (mode === 'live') {
        // task 202605241200-space-ux-polish (round 3 — actually fixes it):
        //
        // The previous patch (isLoading-only guard) still showed empty
        // because `draft` lived in the (now removed) use-space-file hook as
        //     const [draft, setDraft] = useState('')
        //     useEffect(() => setDraft(contentData.content), [content])
        // so the timing is:
        //   isLoading: true                   → "加载中…"
        //   isLoading: false, draft: ''       → MarkdownLiveBody mounts
        //                                       with initialMarkdown=''
        //   (next tick) draft: <real text>    → too late, useMemo([])
        //                                       already seeded editor empty
        //
        // Fix: at mount time, seed the editor from `content` instead of
        // `draft`. `content` comes directly from contentData and is
        // available synchronously the same render that flips isLoading
        // to false. `draft` falls back when the user has unsaved edits
        // they want to keep across a split→live toggle (split's Monaco
        // binds draft; live's Plate seeds from it on remount).
        if (isLoading) {
            return (
                <div className="relative h-full overflow-auto bg-background">
                    <CollabBadge collab={collab} />
                    <div className="flex h-full items-center justify-center px-3 py-2 text-sm text-muted-foreground">
                        加载中…
                    </div>
                </div>
            )
        }
        // draft || content: prefer user-edited draft if it diverged, else
        // the server content. Empty draft on a brand-new file is fine —
        // both are '' so the editor stays empty by design.
        const initialMarkdown = draft || content
        // task 202605242145: key = path::revisionId so Plate remounts when
        // server-known revision changes (including the initial '' → real
        // content hydration). Without the revisionId part, Plate stays
        // mounted with the initial empty Slate value forever (Plate v48's
        // usePlateEditor({value}) is mount-only).
        const liveKey = `${path}::${revisionId ?? 'empty'}`
        return (
            <MarkdownLiveBody
                ref={liveContainerRef}
                key={liveKey}
                initialMarkdown={initialMarkdown}
                readOnly={readOnly}
                collab={collab}
                onMarkdownChange={(md) => {
                    if (md !== draft) setDraft(md)
                }}
            />
        )
    }

    return (
        <div className="relative grid h-full min-h-0 grid-cols-2">
            <CollabBadge collab={collab} />
            <div className="border-r border-border">
                <MonacoEditor
                    language="markdown"
                    value={draft}
                    onChange={(next) => setDraft(next ?? '')}
                    options={{
                        ...MONACO_OPTIONS,
                        readOnly,
                    }}
                />
            </div>
            <div ref={splitPreviewContainerRef} className="overflow-auto">
                {/* task 202605242300: split 右栏与 Live/Read 共用 --space-editor-pad-x，
                    水平边距由 toolbar slider 实时调节。 */}
                <MarkdownView
                    markdown={draft}
                    headingAnchors
                    headingIdPrefix={headingIdPrefix}
                    fullWidth
                    className="py-1"
                    bodyStyle={EDITOR_PAD_X_STYLE}
                />
            </div>
        </div>
    )
}))

MarkdownEditor.displayName = 'MarkdownEditor'
