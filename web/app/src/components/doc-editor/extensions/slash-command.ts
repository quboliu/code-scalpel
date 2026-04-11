import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

export interface SlashCommandItem {
  title: string
  description: string
  icon: string
  command: (props: { editor: any; range: any }) => void
  category: string
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  // Basic blocks
  {
    title: 'Text',
    description: 'Plain text paragraph',
    icon: '¶',
    category: 'basic',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setParagraph().run()
    },
  },
  {
    title: 'Heading 1',
    description: 'Large heading',
    icon: 'H1',
    category: 'basic',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run()
    },
  },
  {
    title: 'Heading 2',
    description: 'Medium heading',
    icon: 'H2',
    category: 'basic',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run()
    },
  },
  {
    title: 'Heading 3',
    description: 'Small heading',
    icon: 'H3',
    category: 'basic',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run()
    },
  },
  {
    title: 'Bullet List',
    description: 'Unordered list',
    icon: '•',
    category: 'basic',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleBulletList().run()
    },
  },
  {
    title: 'Numbered List',
    description: 'Ordered list',
    icon: '1.',
    category: 'basic',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleOrderedList().run()
    },
  },
  {
    title: 'Task List',
    description: 'Checkable todo list',
    icon: '☐',
    category: 'basic',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleTaskList().run()
    },
  },
  {
    title: 'Blockquote',
    description: 'Block quote',
    icon: '"',
    category: 'basic',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleBlockquote().run()
    },
  },
  {
    title: 'Divider',
    description: 'Horizontal rule',
    icon: '─',
    category: 'basic',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHorizontalRule().run()
    },
  },
  // Advanced blocks
  {
    title: 'Code Block',
    description: 'Code with syntax highlighting',
    icon: '</>',
    category: 'advanced',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleCodeBlock().run()
    },
  },
  {
    title: 'Table',
    description: 'Insert a table',
    icon: '▦',
    category: 'advanced',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
    },
  },
  {
    title: 'Image',
    description: 'Upload or paste image',
    icon: '🖼',
    category: 'advanced',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).run()
      // Image upload is handled by the ImageBlock component via a custom event
      const event = new CustomEvent('tiptap:insert-image')
      document.dispatchEvent(event)
    },
  },
  {
    title: 'Callout',
    description: 'Info / warning / error box',
    icon: '💡',
    category: 'advanced',
    command: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setCallout({ type: 'info' }).run()
    },
  },
]

const SLASH_COMMAND_PLUGIN_KEY = new PluginKey('slash-command')

export const SlashCommandExtension = Extension.create({
  name: 'slashCommand',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: SLASH_COMMAND_PLUGIN_KEY,
        props: {
          handleKeyDown(view, event) {
            // The slash command popup is handled in the React component (SlashCommand.tsx)
            // This plugin only sets up decoration for the / character trigger
            return false
          },
          decorations(state) {
            return DecorationSet.empty
          },
        },
      }),
    ]
  },
})
