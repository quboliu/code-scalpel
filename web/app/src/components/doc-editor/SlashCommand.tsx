'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/core'
import { cn } from '@/lib/utils'
import { SLASH_COMMANDS, type SlashCommandItem } from './extensions/slash-command'

interface SlashCommandProps {
  editor: Editor
}

const CATEGORY_LABELS: Record<string, string> = {
  basic: 'Basic Blocks',
  advanced: 'Advanced Blocks',
}

export function SlashCommand({ editor }: SlashCommandProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  const [slashRange, setSlashRange] = useState<{ from: number; to: number } | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const filteredItems = SLASH_COMMANDS.filter(
    (item) =>
      item.title.toLowerCase().includes(query.toLowerCase()) ||
      item.description.toLowerCase().includes(query.toLowerCase())
  )

  const groupedItems = filteredItems.reduce<Record<string, SlashCommandItem[]>>((acc, item) => {
    if (!acc[item.category]) acc[item.category] = []
    acc[item.category].push(item)
    return acc
  }, {})

  const flatItems = Object.values(groupedItems).flat()

  const executeCommand = useCallback(
    (item: SlashCommandItem) => {
      if (!slashRange) return
      item.command({ editor, range: slashRange })
      setIsOpen(false)
      setQuery('')
    },
    [editor, slashRange]
  )

  // Listen for / key in the editor
  useEffect(() => {
    if (!editor) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isOpen) return

      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setSelectedIndex((prev) => (prev + 1) % flatItems.length)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setSelectedIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length)
      } else if (event.key === 'Enter') {
        event.preventDefault()
        if (flatItems[selectedIndex]) {
          executeCommand(flatItems[selectedIndex])
        }
      } else if (event.key === 'Escape') {
        setIsOpen(false)
        setQuery('')
      }
    }

    const handleTransaction = () => {
      const { state } = editor
      const { $from } = state.selection

      // Check if cursor is right after a / at the start of a text node
      const textBefore = $from.parent.textContent.slice(0, $from.parentOffset)
      const slashMatch = textBefore.match(/\/([^/]*)$/)

      if (slashMatch) {
        const from = $from.pos - slashMatch[0].length
        const to = $from.pos
        setSlashRange({ from, to })
        setQuery(slashMatch[1])
        setSelectedIndex(0)

        // Calculate position
        const coords = editor.view.coordsAtPos(from)
        const editorRect = editor.view.dom.getBoundingClientRect()
        setPosition({
          top: coords.bottom - editorRect.top + 4,
          left: coords.left - editorRect.left,
        })
        setIsOpen(true)
      } else {
        if (isOpen) {
          setIsOpen(false)
          setQuery('')
        }
      }
    }

    editor.on('transaction', handleTransaction)
    document.addEventListener('keydown', handleKeyDown, true)

    return () => {
      editor.off('transaction', handleTransaction)
      document.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [editor, isOpen, selectedIndex, flatItems, executeCommand])

  // Scroll selected item into view
  useLayoutEffect(() => {
    if (!menuRef.current || !isOpen) return
    const selected = menuRef.current.querySelector('[data-selected="true"]')
    selected?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex, isOpen])

  if (!isOpen || !position || flatItems.length === 0) return null

  return (
    <div
      ref={menuRef}
      className="absolute z-50 w-64 max-h-72 overflow-auto rounded-lg border bg-popover p-1.5 shadow-lg"
      style={{ top: position.top, left: position.left }}
    >
      {Object.entries(groupedItems).map(([category, items]) => (
        <div key={category}>
          <div className="px-2 py-1.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            {CATEGORY_LABELS[category] || category}
          </div>
          {items.map((item) => {
            const globalIndex = flatItems.indexOf(item)
            return (
              <button
                key={item.title}
                type="button"
                data-selected={globalIndex === selectedIndex}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors',
                  globalIndex === selectedIndex
                    ? 'bg-accent text-accent-foreground'
                    : 'hover:bg-accent/50'
                )}
                onClick={() => executeCommand(item)}
                onMouseEnter={() => setSelectedIndex(globalIndex)}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border bg-background text-xs font-medium">
                  {item.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{item.title}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{item.description}</p>
                </div>
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
