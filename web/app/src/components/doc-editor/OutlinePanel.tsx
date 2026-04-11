'use client'

import { useEffect, useState } from 'react'
import type { Editor } from '@tiptap/core'
import { cn } from '@/lib/utils'
import { List } from 'lucide-react'

interface HeadingItem {
  id: string
  level: number
  text: string
  pos: number
}

interface OutlinePanelProps {
  editor: Editor | null
  className?: string
}

export function OutlinePanel({ editor, className }: OutlinePanelProps) {
  const [headings, setHeadings] = useState<HeadingItem[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)

  useEffect(() => {
    if (!editor) return

    const updateHeadings = () => {
      const items: HeadingItem[] = []
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading') {
          const id = `heading-${pos}`
          items.push({
            id,
            level: node.attrs.level,
            text: node.textContent,
            pos,
          })
        }
      })
      setHeadings(items)
    }

    updateHeadings()
    editor.on('update', updateHeadings)

    // Track cursor position to highlight active heading
    const updateActive = () => {
      const { from } = editor.state.selection
      let closest: HeadingItem | null = null
      for (const h of headings) {
        if (h.pos <= from) closest = h
      }
      setActiveId(closest?.id || null)
    }

    editor.on('selectionUpdate', updateActive)

    return () => {
      editor.off('update', updateHeadings)
      editor.off('selectionUpdate', updateActive)
    }
  }, [editor, headings])

  if (!editor || headings.length === 0) return null

  return (
    <div className={cn('flex flex-col', className)}>
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-border/40">
        <List className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Outline</span>
      </div>
      <nav className="flex-1 overflow-auto py-2">
        {headings.map((heading) => (
          <button
            key={heading.id}
            type="button"
            className={cn(
              'w-full text-left px-3 py-1 text-[12px] leading-5 truncate transition-colors hover:bg-accent/50',
              activeId === heading.id && 'text-primary font-medium bg-accent/30',
              !activeId || activeId !== heading.id ? 'text-muted-foreground' : ''
            )}
            style={{ paddingLeft: `${(heading.level - 1) * 12 + 12}px` }}
            onClick={() => {
              editor.chain().focus().setTextSelection(heading.pos).run()
              // Scroll into view
              const dom = editor.view.domAtPos(heading.pos)
              if (dom.node instanceof HTMLElement) {
                dom.node.scrollIntoView({ behavior: 'smooth', block: 'center' })
              } else if (dom.node.parentElement) {
                dom.node.parentElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
              }
            }}
          >
            {heading.text || '(empty heading)'}
          </button>
        ))}
      </nav>
    </div>
  )
}
