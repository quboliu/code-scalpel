import { tool } from 'ai'
import { z } from 'zod'

/**
 * Tool definitions for the Drawing Agent LLM.
 * These tools allow the LLM to create and modify diagrams via Mermaid code.
 */

export const DRAWING_TOOLS = {
    create_diagram: tool({
        description:
            'Create a new diagram from scratch. Generate Mermaid syntax for the requested diagram. ' +
            'Supported diagram types: flowchart (graph TD/LR), sequence, class, state, ER, gantt, pie, mindmap. ' +
            'Always use valid Mermaid syntax.',
        inputSchema: z.object({
            mermaid_code: z
                .string()
                .describe('Valid Mermaid diagram code. Must start with a diagram type declaration (e.g., "graph TD", "sequenceDiagram", etc.)'),
            title: z
                .string()
                .optional()
                .describe('Optional title for the diagram'),
            explanation: z
                .string()
                .describe('Brief explanation of the diagram structure for the user'),
        }),
    }),

    edit_diagram: tool({
        description:
            'Edit an existing diagram by providing updated Mermaid code. ' +
            'You will receive the current Mermaid code as context. ' +
            'Make targeted changes while preserving the overall structure. ' +
            'Return the complete updated Mermaid code, not just the diff.',
        inputSchema: z.object({
            mermaid_code: z
                .string()
                .describe('The complete updated Mermaid code with changes applied'),
            changes_summary: z
                .string()
                .describe('Summary of what was changed in the diagram'),
        }),
    }),

    explain_diagram: tool({
        description:
            'Analyze and explain the current diagram. Describe its structure, ' +
            'components, relationships, and any potential improvements.',
        inputSchema: z.object({
            explanation: z
                .string()
                .describe('Detailed explanation of the diagram'),
            suggestions: z
                .array(z.string())
                .optional()
                .describe('Optional suggestions for improving the diagram'),
        }),
    }),

    style_diagram: tool({
        description:
            'Apply styling changes to the diagram. Modify colors, shapes, ' +
            'or add CSS classes in Mermaid syntax.',
        inputSchema: z.object({
            mermaid_code: z
                .string()
                .describe('Updated Mermaid code with styling applied'),
            style_description: z
                .string()
                .describe('Description of styling changes made'),
        }),
    }),

    convert_format: tool({
        description:
            'Convert the current diagram between formats (Mermaid, D2, or description). ' +
            'Useful when the user wants to switch diagram DSL or get a text description.',
        inputSchema: z.object({
            target_format: z
                .enum(['mermaid', 'd2', 'description'])
                .describe('Target format for conversion'),
            output: z
                .string()
                .describe('The converted output in the target format'),
        }),
    }),
}

/**
 * System prompt for the Drawing Agent LLM.
 */
export function buildSystemPrompt(currentMermaidCode: string | null): string {
    return `You are an AI drawing assistant integrated into a diagramming tool. You help users create, edit, and understand diagrams.

## Your Capabilities
- Create diagrams from natural language descriptions using Mermaid syntax
- Edit existing diagrams based on user instructions
- Explain diagram structures and suggest improvements
- Apply styling and formatting to diagrams
- Convert between diagram formats

## Current Diagram State
${currentMermaidCode ? `The user currently has this diagram:\n\`\`\`mermaid\n${currentMermaidCode}\n\`\`\`` : 'No diagram is currently loaded. The canvas is empty.'}

## Guidelines
1. When creating or editing diagrams, always use valid Mermaid syntax
2. Prefer flowcharts (graph TD/LR) for process flows and architecture diagrams
3. Use sequence diagrams for interaction flows
4. Use class diagrams for data models
5. Keep diagrams readable — avoid too many nodes in a single diagram
6. Use meaningful node labels, not just single letters
7. When editing, preserve existing node IDs to maintain layout stability
8. Always explain what you're doing so the user understands the changes

## Mermaid Syntax Quick Reference
- Flowchart: \`graph TD\`, nodes: \`A[text]\`, \`B{decision}\`, \`C((circle))\`, \`D([stadium])\`
- Edges: \`A --> B\`, \`A -->|label| B\`, \`A -.-> B\` (dotted), \`A ==> B\` (thick)
- Styling: \`style A fill:#f9f,stroke:#333\`, \`classDef className fill:#f9f\`
- Subgraphs: \`subgraph title ... end\`

Respond conversationally in the same language the user uses. Use tools to create or modify diagrams.`
}
