'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Editor } from '@tiptap/core'
import { FileText, Plus, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/api'

interface DocLinkSearchProps {
  editor: Editor
}

interface SearchResult {
  id: string
  name: string
  slug: string
  summary?: string
}

/**
 * Detects [[ input and shows a search popup to insert a doc-link.
 * Monitors editor transactions for the [[ trigger pattern.
 */
export function DocLinkSearch({ editor }: DocLinkSearchProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  const [bracketRange, setBracketRange] = useState<{ from: number; to: number } | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const searchQuery = useQuery({
    queryKey: ['template-search', query],
    queryFn: () => api.doclinks.search(query),
    enabled: isOpen && query.length > 0,
    staleTime: 1000,
  })

  const results: SearchResult[] = searchQuery.data?.items || []

  const insertLink = useCallback(
    (item: SearchResult) => {
      if (!bracketRange) return
      editor
        .chain()
        .focus()
        .deleteRange(bracketRange)
        .insertDocLink({ templateId: item.id, title: item.name })
        .run()
      setIsOpen(false)
      setQuery('')
    },
    [editor, bracketRange]
  )

  // Detect [[ pattern in editor
  useEffect(() => {
    if (!editor) return

    const handleTransaction = () => {
      const { state } = editor
      const { $from } = state.selection
      const textBefore = $from.parent.textContent.slice(0, $from.parentOffset)
      const match = textBefore.match(/\[\[([^\]]*?)$/)

      if (match) {
        const from = $from.pos - match[0].length
        const to = $from.pos
        setBracketRange({ from, to })
        setQuery(match[1])
        setSelectedIndex(0)

        const coords = editor.view.coordsAtPos(from)
        const editorRect = editor.view.dom.getBoundingClientRect()
        setPosition({
          top: coords.bottom - editorRect.top + 4,
          left: coords.left - editorRect.left,
        })

        if (!isOpen) {
          setIsOpen(true)
          setTimeout(() => inputRef.current?.focus(), 50)
        }
      } else if (isOpen) {
        setIsOpen(false)
        setQuery('')
      }
    }

    editor.on('transaction', handleTransaction)
    return () => { editor.off('transaction', handleTransaction) }
  }, [editor, isOpen])

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIndex((prev) => (prev + 1) % Math.max(results.length, 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIndex((prev) => (prev - 1 + Math.max(results.length, 1)) % Math.max(results.length, 1))
      } else if (e.key === 'Enter' && results[selectedIndex]) {
        e.preventDefault()
        insertLink(results[selectedIndex])
      } else if (e.key === 'Escape') {
        setIsOpen(false)
        setQuery('')
        editor.commands.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [isOpen, results, selectedIndex, insertLink, editor])

  if (!isOpen || !position) return null

  return (
    <div
      ref={menuRef}
      className="absolute z-50 w-72 rounded-lg border bg-popover shadow-lg"
      style={{ top: position.top, left: position.left }}
    >
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Search className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs text-muted-foreground">
          {query ? `Searching "${query}"...` : 'Link a document...'}
        </span>
      </div>

      <div className="max-h-60 overflow-auto p-1.5">
        {results.length === 0 && query.length > 0 && !searchQuery.isLoading && (
          <div className="px-3 py-4 text-center text-sm text-muted-foreground">
            No documents found
          </div>
        )}

        {results.map((item, i) => (
          <button
            key={item.id}
            type="button"
            className={cn(
              'flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors',
              i === selectedIndex ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
            )}
            onClick={() => insertLink(item)}
            onMouseEnter={() => setSelectedIndex(i)}
          >
            <FileText className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate">{item.name}</p>
              {item.summary && (
                <p className="text-[11px] text-muted-foreground truncate">{item.summary}</p>
              )}
            </div>
          </button>
        ))}

        {searchQuery.isLoading && (
          <div className="px-3 py-3 text-center text-xs text-muted-foreground">Searching...</div>
        )}
      </div>
    </div>
  )
}
