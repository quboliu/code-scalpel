'use client'

import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

interface DocGraphViewProps {
  centerId: string
  depth?: number
  className?: string
}

export function DocGraphView({ centerId, depth = 2, className }: DocGraphViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const graphRef = useRef<any>(null)

  const graphQuery = useQuery({
    queryKey: ['link-graph', centerId, depth],
    queryFn: () => api.doclinks.getLinkGraph(centerId, depth),
  })

  useEffect(() => {
    if (!containerRef.current || !graphQuery.data) return
    if (graphQuery.data.nodes.length === 0) return

    let destroyed = false

    const initGraph = async () => {
      // Dynamic import @antv/g6 to avoid SSR issues
      const G6 = await import('@antv/g6')

      if (destroyed || !containerRef.current) return

      // Clean up previous graph
      if (graphRef.current) {
        graphRef.current.destroy()
        graphRef.current = null
      }

      const { nodes, edges } = graphQuery.data!

      const graphData = {
        nodes: nodes.map((n) => ({
          id: n.id,
          data: {
            label: n.name,
            isCenter: n.id === centerId,
            linkCount: n.link_count,
          },
        })),
        edges: edges.map((e, i) => ({
          id: `edge-${i}`,
          source: e.source,
          target: e.target,
        })),
      }

      const graph = new G6.Graph({
        container: containerRef.current!,
        autoFit: 'view',
        layout: {
          type: 'force',
          preventOverlap: true,
          nodeSize: 40,
        },
        node: {
          style: {
            size: (d: any) => (d.data?.isCenter ? 40 : 24 + (d.data?.linkCount || 0) * 3),
            fill: (d: any) => (d.data?.isCenter ? 'hsl(47, 100%, 55%)' : 'hsl(220, 14%, 90%)'),
            stroke: (d: any) => (d.data?.isCenter ? 'hsl(47, 100%, 45%)' : 'hsl(220, 14%, 70%)'),
            lineWidth: 2,
            labelText: (d: any) => d.data?.label || '',
            labelFontSize: 10,
            labelFill: '#666',
            labelPlacement: 'bottom',
            labelOffsetY: 4,
          },
        },
        edge: {
          style: {
            stroke: 'hsl(220, 14%, 80%)',
            lineWidth: 1.5,
            endArrow: true,
          },
        },
        behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
      })

      graph.setData(graphData)
      await graph.render()

      // Click node to navigate
      graph.on('node:click', (evt: any) => {
        const nodeId = evt.target?.id
        if (nodeId && nodeId !== centerId) {
          window.location.href = `/doc-templates/${nodeId}`
        }
      })

      graphRef.current = graph
    }

    initGraph()

    return () => {
      destroyed = true
      if (graphRef.current) {
        graphRef.current.destroy()
        graphRef.current = null
      }
    }
  }, [graphQuery.data, centerId])

  if (graphQuery.isLoading) {
    return (
      <div className={`flex items-center justify-center text-sm text-muted-foreground ${className}`}>
        Loading graph...
      </div>
    )
  }

  if (!graphQuery.data || graphQuery.data.nodes.length === 0) {
    return (
      <div className={`flex items-center justify-center text-sm text-muted-foreground/50 ${className}`}>
        No linked documents yet
      </div>
    )
  }

  return <div ref={containerRef} className={className} style={{ minHeight: 300 }} />
}
