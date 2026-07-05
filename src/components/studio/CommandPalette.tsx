'use client'

import { useEffect, useState } from 'react'
import { useI18n } from '@/lib/i18n'
import * as Dialog from '@radix-ui/react-dialog'
import { Search } from 'lucide-react'

import { type StudioNode, fileTypeOf, ENGINE_COLOR, ENGINE_LABEL } from '@/lib/studio/store'

/* ⌘K command palette (Radix dialog, HF-styled): fuzzy quick-open across the workspace
   files. Web-native (GitHub/Linear ⌘K), not an IDE menu. */

export default function CommandPalette({
  open,
  onOpenChange,
  nodes,
  onSelect,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  nodes: StudioNode[]
  onSelect: (id: string) => void
}) {
  const { locale } = useI18n()
  const zh = locale === 'zh'
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)

  const files = nodes.filter((n) => n.kind !== 'folder')
  const matches = q ? files.filter((f) => f.name.toLowerCase().includes(q.toLowerCase())) : files

  useEffect(() => {
    if (open) {
      setQ('')
      setActive(0)
    }
  }, [open])
  useEffect(() => setActive(0), [q])

  function choose(id: string) {
    onSelect(id)
    onOpenChange(false)
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[1px]" />
        <Dialog.Content
          aria-describedby={undefined}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(a + 1, matches.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              if (matches[active]) choose(matches[active].id)
            }
          }}
          className="fixed left-1/2 top-[18%] z-50 w-[min(560px,92vw)] -translate-x-1/2 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl dark:border-gray-800 dark:bg-gray-900"
        >
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2.5 dark:border-gray-800">
            <Search size={15} className="text-gray-400" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={zh ? '跳转到文件...' : 'Jump to file...'}
              className="w-full bg-transparent text-sm outline-none"
            />
            <span className="font-mono text-[10px] text-gray-400">⌘K</span>
          </div>
          <div className="max-h-[50vh] overflow-y-auto py-1">
            {matches.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-gray-400">{zh ? '没有匹配的文件' : 'No matching files'}</div>
            ) : (
              matches.map((f, i) => {
                const ft = fileTypeOf(f)
                return (
                  <button
                    key={f.id}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(f.id)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] ${
                      i === active ? 'bg-blue-50 dark:bg-blue-950/40' : ''
                    }`}
                  >
                    <span className="h-2 w-2 flex-none rounded-[3px]" style={{ background: ENGINE_COLOR[ft] }} />
                    <span className="flex-1 truncate">{f.name}</span>
                    <span className="font-mono text-[10px] text-gray-400">{ENGINE_LABEL[ft]}</span>
                  </button>
                )
              })
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
