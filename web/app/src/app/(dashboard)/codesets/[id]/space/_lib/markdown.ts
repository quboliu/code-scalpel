import type { Descendant } from '@udecode/slate'
import type { Value } from '@udecode/slate'
import { createPlateEditor, type PlateEditor } from '@udecode/plate-core/react'
import { BasicElementsPlugin } from '@udecode/plate-basic-elements/react'
import { BasicMarksPlugin, BoldPlugin, CodePlugin, ItalicPlugin, UnderlinePlugin } from '@udecode/plate-basic-marks/react'
import { AutoformatPlugin } from '@udecode/plate-autoformat/react'
import type { AutoformatRule } from '@udecode/plate-autoformat'
import { BlockquotePlugin } from '@udecode/plate-block-quote/react'
import { CodeBlockPlugin } from '@udecode/plate-code-block/react'
import { TableCellHeaderPlugin, TableCellPlugin, TablePlugin, TableRowPlugin } from '@udecode/plate-table/react'
import { HeadingPlugin } from '@udecode/plate-heading/react'
import { HorizontalRulePlugin } from '@udecode/plate-horizontal-rule/react'
import { LinkPlugin } from '@udecode/plate-link/react'
import { ListItemPlugin, ListPlugin, NumberedListPlugin } from '@udecode/plate-list/react'
import { BulletedListPlugin } from '@udecode/plate-list/react'
import { MarkdownPlugin, deserializeMd, serializeMd } from '@udecode/plate-markdown'
import remarkGfm from 'remark-gfm'

export const MARKDOWN_EDITOR_PLUGINS = [
    BoldPlugin,
    CodePlugin,
    ItalicPlugin,
    UnderlinePlugin,
    BasicMarksPlugin,
    BasicElementsPlugin,
    BlockquotePlugin,
    CodeBlockPlugin,
    HeadingPlugin,
    HorizontalRulePlugin,
    LinkPlugin,
    TablePlugin,
    TableRowPlugin,
    TableCellPlugin,
    TableCellHeaderPlugin,
    ListPlugin,
    BulletedListPlugin,
    NumberedListPlugin,
    ListItemPlugin,
    MarkdownPlugin.configure({
        options: {
            remarkPlugins: [remarkGfm],
        },
    }),
    AutoformatPlugin.configure({
        options: {
            enableUndoOnDelete: true,
            rules: [
                { mode: 'block', type: 'h1', match: '# ' },
                { mode: 'block', type: 'h2', match: '## ' },
                { mode: 'block', type: 'h3', match: '### ' },
                { mode: 'block', type: 'h4', match: '#### ' },
                { mode: 'block', type: 'h5', match: '##### ' },
                { mode: 'block', type: 'h6', match: '###### ' },
                { mode: 'block', type: 'blockquote', match: '> ' },
                { mode: 'block', type: 'code_block', match: '```' },
                { mode: 'block', type: 'hr', match: ['---', '***', '___'], format: (editor) => editor.tf.insertNodes({ type: 'hr', children: [{ text: '' }] }) },
                { mode: 'block', type: 'li', match: ['- ', '* ', '+ '], preFormat: (editor) => editor.tf.toggleBlock?.('ul') },
                { mode: 'block', type: 'li', match: ['1. ', '1) '], preFormat: (editor) => editor.tf.toggleBlock?.('ol') },
                { mode: 'mark', type: 'bold', match: '**' },
                { mode: 'mark', type: 'bold', match: '__' },
                { mode: 'mark', type: 'code', match: '`' },
                { mode: 'mark', type: 'italic', match: '*' },
                { mode: 'mark', type: 'italic', match: '_' },
                // GFM strikethrough autoformat: typing ~~text~~ becomes a
                // struck-through mark. The mark itself is recognised on
                // deserialise via remark-gfm; this rule just gives the live
                // editing surface parity with read mode.
                { mode: 'mark', type: 'strikethrough', match: '~~' },
            ] as AutoformatRule[],
        },
    }),
]

const DEFAULT_VALUE: Descendant[] = [{ type: 'p', children: [{ text: '' }] }]

export function createSpacePlateEditor(): PlateEditor {
    return createPlateEditor({ plugins: MARKDOWN_EDITOR_PLUGINS })
}

export function looksLikeUnparsedMarkdown(value: unknown): boolean {
    if (!Array.isArray(value) || value.length !== 1) return false
    const node = value[0] as { type?: string; children?: unknown[] }
    if (!node || node.type !== 'p') return false
    const text = Array.isArray(node.children) ? (node.children[0] as { text?: string } | undefined)?.text : undefined
    if (typeof text !== 'string' || text.length < 24) return false
    return /\n#+\s|\n```|\n\|.+\||\n[-*+]\s/.test(text) || text.split('\n').length > 6
}

export function parseMarkdownToValue(editor: PlateEditor, markdown: string): Value {
    if (!markdown.trim()) {
        return DEFAULT_VALUE as Value
    }
    try {
        const parsed = deserializeMd(editor, markdown) as Value
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
    } catch (err) {
        console.warn('[SpaceMarkdown] deserialize failed, fallback to paragraph', err)
    }
    return [{ type: 'p', children: [{ text: markdown.trim() }]}] as Value
}

export function valueToMarkdown(editor: PlateEditor, value: Value): string {
    try {
        editor.children = value
        return serializeMd(editor, { value })
    } catch (err) {
        console.warn('[SpaceMarkdown] serialize failed', err)
        return value
            .map((node) => JSON.stringify(node))
            .join('\n')
            .replace(/[{}\[\]\",]/g, '')
    }
}
