'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface StructureSection {
  level: number
  title: string
  placeholder: string
  content_hints?: string[]
  children?: StructureSection[]
}

export interface StructureData {
  type: 'structure'
  sections: StructureSection[]
}

interface StructureViewProps {
  data: StructureData
  editable?: boolean
  onChange?: (data: StructureData) => void
  className?: string
}

export function StructureView({ data, editable = false, onChange, className }: StructureViewProps) {
  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-sm font-semibold">Document Skeleton</span>
        <span className="text-[11px] text-muted-foreground">
          ({countSections(data.sections)} sections)
        </span>
      </div>
      {data.sections.map((section, i) => (
        <SectionNode
          key={i}
          section={section}
          editable={editable}
          depth={0}
        />
      ))}
      {editable && (
        <button
          type="button"
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground px-2 py-1.5"
        >
          <Plus className="h-3 w-3" /> Add section
        </button>
      )}
    </div>
  )
}

function SectionNode({ section, editable, depth }: { section: StructureSection; editable: boolean; depth: number }) {
  const [expanded, setExpanded] = useState(true)
  const hasChildren = section.children && section.children.length > 0
  const headingTag = `H${section.level}`

  return (
    <div className={cn('rounded-lg border bg-card', depth > 0 && 'ml-4')}>
      <div className="flex items-start gap-2 px-3 py-2">
        {editable && <GripVertical className="h-4 w-4 text-muted-foreground/40 mt-0.5 cursor-grab" />}

        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="mt-0.5"
        >
          {hasChildren ? (
            expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />
          ) : (
            <div className="w-3.5" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono font-bold text-muted-foreground bg-muted px-1 py-0.5 rounded">
              {headingTag}
            </span>
            <span className="text-sm font-medium">{section.title}</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">{section.placeholder}</p>
          {section.content_hints && section.content_hints.length > 0 && (
            <div className="flex gap-1 mt-1 flex-wrap">
              {section.content_hints.map((hint, i) => (
                <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                  {hint}
                </span>
              ))}
            </div>
          )}
        </div>

        {editable && (
          <div className="flex gap-0.5 shrink-0">
            <button type="button" className="p-1 rounded hover:bg-accent" title="Edit">
              <Pencil className="h-3 w-3 text-muted-foreground" />
            </button>
            <button type="button" className="p-1 rounded hover:bg-destructive/10" title="Delete">
              <Trash2 className="h-3 w-3 text-muted-foreground" />
            </button>
          </div>
        )}
      </div>

      {expanded && hasChildren && (
        <div className="pb-2 px-2">
          {section.children!.map((child, i) => (
            <SectionNode key={i} section={child} editable={editable} depth={depth + 1} />
          ))}
          {editable && (
            <button
              type="button"
              className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground ml-4 px-2 py-1"
            >
              <Plus className="h-2.5 w-2.5" /> Add sub-section
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function countSections(sections: StructureSection[]): number {
  let count = sections.length
  for (const s of sections) {
    if (s.children) count += countSections(s.children)
  }
  return count
}
