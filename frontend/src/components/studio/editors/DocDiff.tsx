'use client'

import { useEffect, useRef } from 'react'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { unifiedMergeView } from '@codemirror/merge'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'

/* Inline diff for a doc-creation proposal: a read-only CM6 unified merge view showing the
   proposed markdown with additions/deletions vs the original. Whole-document acceptance
   (mergeControls off) — apply/reject live on the proposal card. */

export default function DocDiff({ original, proposed }: { original: string; proposed: string }) {
  const host = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!host.current) return
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: proposed,
        extensions: [
          EditorView.editable.of(false),
          EditorView.lineWrapping,
          markdown({ base: markdownLanguage }),
          unifiedMergeView({ original, mergeControls: false }),
        ],
      }),
    })
    return () => view.destroy()
  }, [original, proposed])

  return (
    <div
      ref={host}
      className="cs-doc-diff max-h-64 overflow-auto rounded-lg border border-gray-200 font-mono text-[11.5px] leading-relaxed dark:border-gray-800"
    />
  )
}
