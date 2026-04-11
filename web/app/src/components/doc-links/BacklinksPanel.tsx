'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, FileText, Link2 } from 'lucide-react'
import { api, type DocLink } from '@/lib/api'
import { cn } from '@/lib/utils'

interface BacklinksPanelProps {
  templateId: string
  className?: string
}

export function BacklinksPanel({ templateId, className }: BacklinksPanelProps) {
  const backlinksQuery = useQuery({
    queryKey: ['backlinks', templateId],
    queryFn: () => api.doclinks.getBacklinks(templateId),
  })

  const outgoingQuery = useQuery({
    queryKey: ['outgoing-links', templateId],
    queryFn: () => api.doclinks.getOutgoing(templateId),
  })

  const backlinks = backlinksQuery.data?.links || []
  const outgoing = outgoingQuery.data?.links || []

  return (
    <div className={cn('flex flex-col', className)}>
      {/* Backlinks */}
      <div className="border-b border-border/40">
        <div className="flex items-center gap-1.5 px-3 py-2">
          <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Backlinks ({backlinks.length})
          </span>
        </div>
        <div className="px-2 pb-2 space-y-1">
          {backlinks.length === 0 ? (
            <p className="px-2 py-3 text-[11px] text-muted-foreground/50 text-center">
              No documents link to this one yet
            </p>
          ) : (
            backlinks.map((link) => (
              <BacklinkItem key={link.id} link={link} type="backlink" />
            ))
          )}
        </div>
      </div>

      {/* Outgoing */}
      <div>
        <div className="flex items-center gap-1.5 px-3 py-2">
          <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Outgoing ({outgoing.length})
          </span>
        </div>
        <div className="px-2 pb-2 space-y-1">
          {outgoing.length === 0 ? (
            <p className="px-2 py-3 text-[11px] text-muted-foreground/50 text-center">
              No outgoing links
            </p>
          ) : (
            outgoing.map((link) => (
              <BacklinkItem key={link.id} link={link} type="outgoing" />
            ))
          )}
        </div>
      </div>
    </div>
  )
}

function BacklinkItem({ link, type }: { link: DocLink; type: 'backlink' | 'outgoing' }) {
  const templateName = link.template?.name || link.anchor_text || 'Unknown'
  const templateId = type === 'backlink' ? link.source_template_id : link.target_template_id

  return (
    <a
      href={`/doc-templates/${templateId}`}
      className="flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-accent/50 transition-colors group"
    >
      <FileText className="h-3.5 w-3.5 shrink-0 mt-0.5 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-medium truncate group-hover:text-primary transition-colors">
          {templateName}
        </p>
        {link.context_snippet && (
          <p className="text-[11px] text-muted-foreground/70 truncate leading-4">
            {link.context_snippet}
          </p>
        )}
      </div>
    </a>
  )
}
