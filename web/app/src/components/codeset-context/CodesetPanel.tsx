'use client'

import { useQuery } from '@tanstack/react-query'
import { Package, ExternalLink, Unlink } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

interface CodesetPanelProps {
  templateId: string
  className?: string
}

export function CodesetPanel({ templateId, className }: CodesetPanelProps) {
  // Query the workspace bindings for this template
  const bindingsQuery = useQuery({
    queryKey: ['template-bindings', templateId],
    queryFn: async () => {
      // Use projects list and filter those bound to this template
      const { projects } = await api.projects.list()
      // For now, show all projects — full binding awareness requires
      // a dedicated API endpoint (Phase 3 backend extension)
      return projects || []
    },
  })

  const projects = bindingsQuery.data || []

  return (
    <div className={cn('flex flex-col', className)}>
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-border/40">
        <Package className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Code Collections
        </span>
      </div>

      <div className="p-2 space-y-1">
        {projects.length === 0 ? (
          <p className="px-2 py-4 text-[11px] text-muted-foreground/50 text-center">
            No code collections linked yet.
            <br />
            Use the header dropdown to add one.
          </p>
        ) : (
          projects.slice(0, 10).map((project) => (
            <div
              key={project.id}
              className="flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-accent/50 transition-colors group"
            >
              <Package className="h-3.5 w-3.5 shrink-0 mt-0.5 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-medium truncate">{project.name}</p>
                {project.description && (
                  <p className="text-[11px] text-muted-foreground/70 truncate">{project.description}</p>
                )}
                {project.language && (
                  <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                    {project.language}
                  </span>
                )}
              </div>
              <a
                href={`/graph-db/${project.id}`}
                className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5"
                title="Open code collection"
              >
                <ExternalLink className="h-3 w-3 text-muted-foreground" />
              </a>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
