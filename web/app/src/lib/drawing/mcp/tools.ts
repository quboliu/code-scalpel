/**
 * MCP (Model Context Protocol) tool definitions for the Drawing Agent.
 *
 * These tools can be exposed via an MCP server to allow external AI agents
 * (Claude Desktop, Cursor, VS Code, etc.) to create and manipulate diagrams.
 *
 * Integration paths:
 * 1. Standalone MCP server (Node.js stdio)
 * 2. HTTP API endpoint (for A2A integration)
 * 3. Next.js API route (for web-based agents)
 */

export interface MCPToolDefinition {
    name: string
    description: string
    inputSchema: {
        type: 'object'
        properties: Record<string, any>
        required: string[]
    }
}

export const MCP_TOOLS: MCPToolDefinition[] = [
    {
        name: 'drawing_create_diagram',
        description:
            'Create a new diagram from Mermaid code. The diagram will be rendered on the canvas and can be further edited.',
        inputSchema: {
            type: 'object',
            properties: {
                mermaid_code: {
                    type: 'string',
                    description:
                        'Valid Mermaid diagram code. Must start with a diagram type (graph TD, sequenceDiagram, classDiagram, etc.)',
                },
                title: {
                    type: 'string',
                    description: 'Optional title for the diagram',
                },
            },
            required: ['mermaid_code'],
        },
    },
    {
        name: 'drawing_edit_diagram',
        description:
            'Edit the current diagram by providing updated Mermaid code. Returns the previous and new diagram state.',
        inputSchema: {
            type: 'object',
            properties: {
                mermaid_code: {
                    type: 'string',
                    description: 'The complete updated Mermaid code',
                },
            },
            required: ['mermaid_code'],
        },
    },
    {
        name: 'drawing_get_current',
        description:
            'Get the current diagram state as Mermaid code and element count. Useful for understanding what is currently on the canvas.',
        inputSchema: {
            type: 'object',
            properties: {},
            required: [],
        },
    },
    {
        name: 'drawing_export',
        description:
            'Export the current diagram in a specified format.',
        inputSchema: {
            type: 'object',
            properties: {
                format: {
                    type: 'string',
                    enum: ['mermaid', 'excalidraw-json', 'svg'],
                    description: 'Export format',
                },
            },
            required: ['format'],
        },
    },
    {
        name: 'drawing_apply_template',
        description:
            'Apply a predefined diagram template. Available templates: flow-basic, flow-login, flow-cicd, arch-microservice, arch-three-tier, seq-api, seq-oauth, er-ecommerce, state-order, mind-project, gantt-sprint',
        inputSchema: {
            type: 'object',
            properties: {
                template_id: {
                    type: 'string',
                    description: 'ID of the template to apply',
                },
            },
            required: ['template_id'],
        },
    },
    {
        name: 'drawing_style_elements',
        description:
            'Apply styling to specific elements in the diagram. Modify colors, stroke, opacity, etc.',
        inputSchema: {
            type: 'object',
            properties: {
                element_ids: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'IDs of elements to style (use drawing_get_current to find IDs)',
                },
                style: {
                    type: 'object',
                    properties: {
                        strokeColor: { type: 'string', description: 'Stroke color (hex)' },
                        backgroundColor: { type: 'string', description: 'Fill color (hex)' },
                        strokeWidth: { type: 'number', description: 'Stroke width in px' },
                        opacity: { type: 'number', description: 'Opacity 0-100' },
                        roughness: { type: 'number', description: '0=sharp, 1=rough, 2=sketchy' },
                    },
                    description: 'Style properties to apply',
                },
            },
            required: ['element_ids', 'style'],
        },
    },
]

/**
 * MCP tool handler interface.
 * Each tool returns a structured result that can be serialized for the MCP response.
 */
export interface MCPToolResult {
    content: Array<{
        type: 'text'
        text: string
    }>
    isError?: boolean
}
