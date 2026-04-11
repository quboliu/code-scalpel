import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import Typography from '@tiptap/extension-typography'
import Highlight from '@tiptap/extension-highlight'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { Table } from '@tiptap/extension-table'
import { TableRow } from '@tiptap/extension-table'
import { TableCell } from '@tiptap/extension-table'
import { TableHeader } from '@tiptap/extension-table'
import Image from '@tiptap/extension-image'
import Link from '@tiptap/extension-link'
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import Dropcursor from '@tiptap/extension-dropcursor'
import CharacterCount from '@tiptap/extension-character-count'
import { Color } from '@tiptap/extension-color'
import { TextStyle } from '@tiptap/extension-text-style'
import Underline from '@tiptap/extension-underline'
import HorizontalRule from '@tiptap/extension-horizontal-rule'
import { common, createLowlight } from 'lowlight'

import { CalloutExtension } from '../extensions/callout'
import { CodeEmbedExtension } from '../extensions/code-embed'
import { DocLinkExtension } from '../extensions/doc-link'
import { ExtractionBlockExtension } from '../extensions/extraction-block'
import { SlashCommandExtension } from '../extensions/slash-command'

const lowlight = createLowlight(common)

export function getExtensions(placeholder?: string) {
  return [
    StarterKit.configure({
      codeBlock: false, // replaced by CodeBlockLowlight
      dropcursor: false, // configured separately
      horizontalRule: false, // configured separately
    }),
    Placeholder.configure({
      placeholder: placeholder || 'Type / for commands...',
    }),
    Typography,
    Highlight.configure({ multicolor: true }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Table.configure({ resizable: true }),
    TableRow,
    TableCell,
    TableHeader,
    Image.configure({
      allowBase64: false,
      HTMLAttributes: { class: 'rounded-lg max-w-full' },
    }),
    Link.configure({
      openOnClick: false,
      HTMLAttributes: { class: 'text-primary underline cursor-pointer' },
    }),
    CodeBlockLowlight.configure({ lowlight }),
    Dropcursor.configure({ color: 'hsl(var(--primary))', width: 2 }),
    CharacterCount,
    Color,
    TextStyle,
    Underline,
    HorizontalRule,
    CalloutExtension,
    CodeEmbedExtension,
    DocLinkExtension,
    ExtractionBlockExtension,
    SlashCommandExtension,
  ]
}
