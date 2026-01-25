'use client'

import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Loader2, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function GraphPage() {
    const params = useParams()
    const projectId = params.id as string
    const containerRef = useRef<HTMLDivElement>(null)
    const graphRef = useRef<any>(null)
    const renderAttemptsRef = useRef(0)
    const [renderError, setRenderError] = useState<string | null>(null)

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const { data: graphData, isLoading, error } = useQuery({
        queryKey: ['graph', projectId],
        queryFn: () => api.graph.get(projectId, 500),
    })

    useEffect(() => {
        if (!containerRef.current || !graphData || graphData.nodes.length === 0) return

        // Dynamically import G6 to avoid SSR issues
        import('@antv/g6').then(({ Graph }) => {
            // Destroy existing graph
            if (graphRef.current) {
                graphRef.current.destroy()
            }

            // Transform data for G6
            const nodes = graphData.nodes.map((node) => ({
                id: node.id,
                data: {
                    label: node.name || node.id,
                    type: node.type,
                    ...node.properties,
                },
            }))

            const nodeIds = new Set(nodes.map((n) => n.id))
            const edges = graphData.edges
                .filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target))
                .map((edge, index) => ({
                    id: `edge-${index}`,
                    source: edge.source,
                    target: edge.target,
                    data: {
                        type: edge.type,
                        ...edge.properties,
                    },
                }))

            // Node color by type
            const nodeColors: Record<string, string> = {
                Package: '#10b981',
                Function: '#3b82f6',
                Struct: '#f59e0b',
                Interface: '#8b5cf6',
                Method: '#06b6d4',
                File: '#6b7280',
                Unknown: '#9ca3af',
            }

            const renderGraph = () => {
                if (!containerRef.current) return
                const { width, height } = containerRef.current.getBoundingClientRect()
                if (width === 0 || height === 0) {
                    renderAttemptsRef.current += 1
                    if (renderAttemptsRef.current < 5) {
                        setTimeout(renderGraph, 100)
                    }
                    return
                }

                renderAttemptsRef.current = 0
                setRenderError(null)

                const graph = new Graph({
                    container: containerRef.current!,
                    width,
                    height,
                    data: { nodes, edges },
                    layout: {
                        type: 'dagre',
                        rankdir: 'TB',
                        nodesep: 60,
                        ranksep: 80,
                    },
                    node: {
                        style: {
                            size: 40,
                            labelText: (d: any) => d.data?.label || d.id,
                            labelPlacement: 'bottom',
                            labelFontSize: 10,
                            fill: (d: any) => nodeColors[d.data?.type] || nodeColors.Unknown,
                            stroke: '#fff',
                            lineWidth: 2,
                        },
                    },
                    edge: {
                        style: {
                            stroke: '#cbd5e1',
                            lineWidth: 1,
                            endArrow: true,
                        },
                    },
                    behaviors: [
                        'drag-canvas',
                        'zoom-canvas',
                        'drag-element',
                        'click-select',
                    ],
                    autoFit: 'view',
                    padding: 40,
                })

                graph.render()
                graphRef.current = graph

                // Handle window resize
                const handleResize = () => {
                    if (containerRef.current && graphRef.current) {
                        graphRef.current.setSize(
                            containerRef.current.offsetWidth,
                            containerRef.current.offsetHeight
                        )
                    }
                }
                window.addEventListener('resize', handleResize)
            }

            try {
                renderGraph()
            } catch (err) {
                setRenderError('Graph render failed. Please refresh the page.')
                // eslint-disable-next-line no-console
                console.error(err)
            }

            return () => {}
        })

        return () => {
            if (graphRef.current) {
                graphRef.current.destroy()
                graphRef.current = null
            }
        }
    }, [graphData])

    const handleZoomIn = () => {
        if (graphRef.current) {
            graphRef.current.zoomTo(graphRef.current.getZoom() * 1.2)
        }
    }

    const handleZoomOut = () => {
        if (graphRef.current) {
            graphRef.current.zoomTo(graphRef.current.getZoom() * 0.8)
        }
    }

    const handleFitView = () => {
        if (graphRef.current) {
            graphRef.current.fitView()
        }
    }

    return (
        <div>
            {/* Back Link */}
            <div className="mb-6">
                <Link
                    href={`/projects/${projectId}`}
                    className="text-sm text-gray-600 hover:text-gray-900 flex items-center"
                >
                    <ArrowLeft className="h-4 w-4 mr-1" />
                    Back to Project
                </Link>
            </div>

            {/* Header */}
            <div className="flex justify-between items-center mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Knowledge Graph</h1>
                    <p className="text-gray-600">{project?.name}</p>
                </div>
                <div className="flex items-center space-x-2">
                    <Button variant="outline" size="sm" onClick={handleZoomOut}>
                        <ZoomOut className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleZoomIn}>
                        <ZoomIn className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleFitView}>
                        <Maximize2 className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            {/* Stats */}
            {graphData && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                    <Card>
                        <CardContent className="p-4 text-center">
                            <p className="text-2xl font-bold text-primary-600">{graphData.total_nodes}</p>
                            <p className="text-sm text-gray-500">Nodes</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="p-4 text-center">
                            <p className="text-2xl font-bold text-primary-600">{graphData.total_edges}</p>
                            <p className="text-sm text-gray-500">Edges</p>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Graph Container */}
            <Card>
                <CardContent className="p-0">
                    {isLoading ? (
                        <div className="flex items-center justify-center h-[600px]">
                            <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
                        </div>
                    ) : error ? (
                        <div className="flex items-center justify-center h-[600px] text-red-600">
                            Failed to load graph data
                        </div>
                    ) : graphData?.nodes.length === 0 ? (
                        <div className="flex items-center justify-center h-[600px] text-gray-500">
                            No graph data available. Run analysis first.
                        </div>
                    ) : renderError ? (
                        <div className="flex items-center justify-center h-[600px] text-red-600">
                            {renderError}
                        </div>
                    ) : (
                        <div
                            ref={containerRef}
                            className="w-full h-[600px] bg-gray-50"
                        />
                    )}
                </CardContent>
            </Card>

            {/* Legend */}
            <Card className="mt-6">
                <CardHeader>
                    <CardTitle className="text-sm">Node Types</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-wrap gap-4">
                        {[
                            { type: 'Package', color: '#10b981' },
                            { type: 'Function', color: '#3b82f6' },
                            { type: 'Struct', color: '#f59e0b' },
                            { type: 'Interface', color: '#8b5cf6' },
                            { type: 'Method', color: '#06b6d4' },
                        ].map(({ type, color }) => (
                            <div key={type} className="flex items-center space-x-2">
                                <div
                                    className="w-4 h-4 rounded-full"
                                    style={{ backgroundColor: color }}
                                />
                                <span className="text-sm text-gray-700">{type}</span>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
