'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Compartment, EditorState } from '@codemirror/state'
import { EditorView, keymap, placeholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'

import { livePreview } from '@/lib/editor/livePreview'
import { MarkdownView } from '@/components/studio/MarkdownView'
import { getDoc, saveDoc, publishDoc, type DocItem } from '@/lib/studio'

/* The three-mode document editor (Studio). Same CM6 markdown state backs Source
   and Live (Live layers livePreview() on); Reading renders read-only via
   MarkdownView. Styled as a DOCUMENT, not a code editor — a scoped CM6 theme
   overrides the global code-editor look (sans body, comfy line-height, centered
   column, page-scroll, no gutter). Edits autosave to the same Document Articles reads. */

type Mode = 'source' | 'live' | 'reading'
type SaveState = 'idle' | 'saving' | 'saved' | 'error'

const MODES: { id: Mode; label: string }[] = [
  { id: 'source', label: 'Source' },
  { id: 'live', label: 'Live' },
  { id: 'reading', label: 'Reading' },
]

export default function DocEditor({ id }: { id: string }) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const viewRef = useRef<EditorView | null>(null)
  const lpComp = useRef(new Compartment())
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef({ title: '', markdown: '' })

  const [doc, setDoc] = useState<DocItem | null>(null)
  const [title, setTitle] = useState('')
  const [md, setMd] = useState('')
  const [mode, setMode] = useState<Mode>('live')
  const [save, setSave] = useState<SaveState>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    getDoc(id)
      .then((d) => {
        if (!alive) return
        setDoc(d)
        setTitle(d.title || '')
        setMd(d.markdown || '')
        latest.current = { title: d.title || '', markdown: d.markdown || '' }
      })
      .catch((e) => alive && setError(String(e)))
    return () => {
      alive = false
    }
  }, [id])

  useEffect(() => {
    if (!doc || !hostRef.current || viewRef.current) return
    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc: doc.markdown || '',
        extensions: [
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          markdown({ base: markdownLanguage }),
          EditorView.lineWrapping,
          placeholder('Start writing…'),
          lpComp.current.of(mode === 'live' ? livePreview() : []),
          EditorView.updateListener.of((u) => {
            if (!u.docChanged) return
            const next = u.state.doc.toString()
            setMd(next)
            latest.current = { ...latest.current, markdown: next }
            scheduleSave()
          }),
        ],
      }),
    })
    viewRef.current = view
    return () => {
      view.destroy()
      viewRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    view.dispatch({ effects: lpComp.current.reconfigure(mode === 'live' ? livePreview() : []) })
    if (mode !== 'reading') view.requestMeasure()
  }, [mode])

  function scheduleSave() {
    setSave('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(flush, 1000)
  }

  async function flush() {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
      saveTimer.current = null
    }
    try {
      await saveDoc(id, { title: latest.current.title, markdown: latest.current.markdown })
      setSave('saved')
    } catch {
      setSave('error')
    }
  }

  function onTitle(v: string) {
    setTitle(v)
    latest.current = { ...latest.current, title: v }
    scheduleSave()
  }

  async function onPublish() {
    await flush()
    try {
      await publishDoc(id)
      setSave('saved')
    } catch {
      setSave('error')
    }
  }

  if (error) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-8 text-sm text-gray-500">
        Couldn’t load this document.
        <Link href="/studio" className="ml-1 text-blue-600 underline">
          Back to Studio
        </Link>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* minimal top bar */}
      <div className="flex flex-none items-center gap-3 border-b border-gray-100 px-4 py-2.5 dark:border-gray-800">
        <Link
          href="/studio"
          className="flex-none text-sm text-gray-500 transition-colors hover:text-gray-900 dark:hover:text-gray-200"
        >
          ‹ Studio
        </Link>
        <div className="flex-1" />
        <div className="flex items-center rounded-lg bg-gray-100 p-0.5 text-[13px] dark:bg-gray-800">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`rounded-md px-2.5 py-1 transition ${
                mode === m.id
                  ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-950 dark:text-gray-100'
                  : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span className="w-12 flex-none text-right text-xs text-gray-400">
          {save === 'saving' ? 'Saving…' : save === 'saved' ? 'Saved' : save === 'error' ? 'Error' : ''}
        </span>
        <button
          type="button"
          onClick={onPublish}
          className="flex-none rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-gray-700 dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-white"
        >
          Publish
        </button>
      </div>

      {/* page-scroll document surface, centered narrow column */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="cs-doc-surface mx-auto w-full max-w-[720px] px-6 py-12 sm:px-8">
          <input
            value={title}
            onChange={(e) => onTitle(e.target.value)}
            placeholder="Untitled"
            className="mb-4 w-full bg-transparent text-4xl font-bold tracking-tight outline-none placeholder:text-gray-300 dark:placeholder:text-gray-600"
          />
          <div ref={hostRef} className={mode === 'reading' ? 'hidden' : ''} />
          {mode === 'reading' && <MarkdownView markdown={md} />}
        </div>
      </div>
    </div>
  )
}
