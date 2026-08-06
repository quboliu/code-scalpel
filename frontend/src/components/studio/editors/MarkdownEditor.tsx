'use client'

import { useEffect, useRef } from 'react'
import { Compartment, EditorState } from '@codemirror/state'
import { EditorView, keymap, placeholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'

import { livePreview } from '@/lib/editor/livePreview'
import { docTheme, markdownHighlight } from '@/lib/editor/docTheme'
import { MarkdownView } from '@/components/studio/MarkdownView'
import { cn } from '@/lib/cn'
import { DEFAULT_READER_PREFERENCES, type StudioReaderPreferences } from '@/lib/studio/readerPreferences'

/* Store-driven Markdown editor (the Canvas's markdown family). Same CM6 state backs
   源码 and Live (Live layers livePreview() on); 阅读 renders read-only via MarkdownView.
   Controlled: `value` is owned by the Canvas (→ StudioStore); we replace the doc on an
   external change (file switch) but never on our own keystroke echo. Decoupled from any
   backend — that's the storage-agnostic Creation capability.

   The reader-preference modifier classes ride on the cs-doc-surface wrapper so 源码/Live/
   阅读 all pick up 字体/小字号/行距/全宽 uniformly (see app/globals.css var system). */

export default function MarkdownEditor({
  value,
  mode,
  onChange,
  onViewChange,
  preferences = DEFAULT_READER_PREFERENCES,
  headingIdPrefix = '',
}: {
  value: string
  mode: string
  onChange: (v: string) => void
  onViewChange?: (v: EditorView | null) => void
  preferences?: StudioReaderPreferences
  headingIdPrefix?: string
}) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const viewRef = useRef<EditorView | null>(null)
  const lpComp = useRef(new Compartment())
  const onChangeRef = useRef(onChange)
  const lastEmitted = useRef(value)
  onChangeRef.current = onChange

  // Mount the editor once.
  useEffect(() => {
    if (!hostRef.current || viewRef.current) return
    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          markdown({ base: markdownLanguage }),
          docTheme,
          markdownHighlight,
          EditorView.lineWrapping,
          placeholder('Start writing...'),
          lpComp.current.of(mode === 'live' ? livePreview() : []),
          EditorView.updateListener.of((u) => {
            if (!u.docChanged) return
            const v = u.state.doc.toString()
            lastEmitted.current = v
            onChangeRef.current(v)
          }),
        ],
      }),
    })
    viewRef.current = view
    onViewChange?.(view)
    return () => {
      onViewChange?.(null)
      view.destroy()
      viewRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // External value change (e.g. switching files) — replace the doc, but ignore our own echo.
  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const cur = view.state.doc.toString()
    if (value === cur) return
    if (value !== lastEmitted.current) {
      view.dispatch({ changes: { from: 0, to: cur.length, insert: value } })
    }
    lastEmitted.current = value
  }, [value])

  // Mode change — toggle the live-preview decorations.
  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    view.dispatch({ effects: lpComp.current.reconfigure(mode === 'live' ? livePreview() : []) })
    if (mode !== 'reading') view.requestMeasure()
  }, [mode])

  return (
    <div
      className={cn(
        'cs-doc-surface markdown-document-surface mx-auto w-full px-5 py-8 lg:px-8',
        preferences.smallText && 'markdown-small',
        preferences.typography === 'serif' && 'markdown-serif',
        preferences.typography === 'mono' && 'markdown-mono',
        preferences.lineSpacing === 'compact' && 'markdown-lines-compact',
        preferences.lineSpacing === 'relaxed' && 'markdown-lines-relaxed',
        preferences.fullWidth ? 'max-w-[1120px]' : 'max-w-[820px]',
      )}
    >
      <div ref={hostRef} className={mode === 'reading' ? 'hidden' : ''} />
      {mode === 'reading' && (
        <MarkdownView
          markdown={value}
          typography={preferences.typography}
          lineSpacing={preferences.lineSpacing}
          smallText={preferences.smallText}
          fullWidth={preferences.fullWidth}
          headingAnchors
          headingIdPrefix={headingIdPrefix}
        />
      )}
    </div>
  )
}
