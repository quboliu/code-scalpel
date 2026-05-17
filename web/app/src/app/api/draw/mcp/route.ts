import { NextResponse } from 'next/server'
import { MCP_TOOLS, type MCPToolResult } from '@/app/(dashboard)/draw/_legacy/lib/drawing/mcp/tools'
import { DIAGRAM_TEMPLATES } from '@/app/(dashboard)/draw/_legacy/lib/drawing/templates'

/**
 * HTTP endpoint that exposes MCP-compatible tool interfaces.
 *
 * GET  /api/draw/mcp         → List available tools (for discovery)
 * POST /api/draw/mcp         → Execute a tool
 *
 * This endpoint serves as a bridge between external agents and the drawing canvas.
 * The actual canvas state is managed client-side; this endpoint handles
 * stateless operations (template lookup, code generation, format conversion).
 *
 * For stateful operations (current canvas state), the client posts
 * the current state alongside the tool call.
 */

export async function GET() {
    return NextResponse.json({
        name: 'code-scalpel-drawing-agent',
        version: '1.0.0',
        description: 'Drawing Agent MCP tools for diagram creation and manipulation',
        tools: MCP_TOOLS,
    })
}

export async function POST(req: Request) {
    const body = await req.json()
    const { tool_name, arguments: args, current_state } = body as {
        tool_name: string
        arguments: Record<string, any>
        current_state?: {
            mermaid_code?: string
            elements?: any[]
            element_count?: number
        }
    }

    try {
        const result = handleToolCall(tool_name, args, current_state)
        return NextResponse.json(result)
    } catch (err: any) {
        const errorResult: MCPToolResult = {
            content: [{ type: 'text', text: `Error: ${err.message}` }],
            isError: true,
        }
        return NextResponse.json(errorResult, { status: 400 })
    }
}

function handleToolCall(
    toolName: string,
    args: Record<string, any>,
    currentState?: Record<string, any>,
): MCPToolResult {
    switch (toolName) {
        case 'drawing_create_diagram':
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            action: 'create',
                            mermaid_code: args.mermaid_code,
                            title: args.title || null,
                            message: 'Diagram created successfully. Apply the mermaid_code to the canvas.',
                        }),
                    },
                ],
            }

        case 'drawing_edit_diagram':
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            action: 'edit',
                            previous_code: currentState?.mermaid_code || null,
                            new_code: args.mermaid_code,
                            message: 'Diagram updated. Apply the new mermaid_code to the canvas.',
                        }),
                    },
                ],
            }

        case 'drawing_get_current':
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            mermaid_code: currentState?.mermaid_code || '(empty canvas)',
                            element_count: currentState?.element_count || 0,
                        }),
                    },
                ],
            }

        case 'drawing_export':
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            format: args.format,
                            content:
                                args.format === 'mermaid'
                                    ? currentState?.mermaid_code || ''
                                    : args.format === 'excalidraw-json'
                                      ? JSON.stringify({ elements: currentState?.elements || [] })
                                      : '(SVG export requires client-side rendering)',
                        }),
                    },
                ],
            }

        case 'drawing_apply_template': {
            const template = DIAGRAM_TEMPLATES.find((t) => t.id === args.template_id)
            if (!template) {
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Template "${args.template_id}" not found. Available: ${DIAGRAM_TEMPLATES.map((t) => t.id).join(', ')}`,
                        },
                    ],
                    isError: true,
                }
            }
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            action: 'apply_template',
                            template_id: template.id,
                            template_name: template.name,
                            mermaid_code: template.mermaidCode,
                            message: `Template "${template.name}" applied. Apply the mermaid_code to the canvas.`,
                        }),
                    },
                ],
            }
        }

        case 'drawing_style_elements':
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            action: 'style',
                            element_ids: args.element_ids,
                            style: args.style,
                            message: 'Style changes prepared. Apply to the canvas elements.',
                        }),
                    },
                ],
            }

        default:
            return {
                content: [
                    {
                        type: 'text',
                        text: `Unknown tool: ${toolName}. Available tools: ${MCP_TOOLS.map((t) => t.name).join(', ')}`,
                    },
                ],
                isError: true,
            }
    }
}
