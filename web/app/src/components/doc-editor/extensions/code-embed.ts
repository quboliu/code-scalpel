import { Node, mergeAttributes } from '@tiptap/core'

export interface CodeEmbedAttributes {
  projectId: string | null
  projectName: string
  filePath: string
  startLine: number
  endLine: number
  language: string
  content: string
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    codeEmbed: {
      insertCodeEmbed: (attrs: CodeEmbedAttributes) => ReturnType
    }
  }
}

export const CodeEmbedExtension = Node.create({
  name: 'codeEmbed',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      projectId: { default: null },
      projectName: { default: '' },
      filePath: { default: '' },
      startLine: { default: 1 },
      endLine: { default: 1 },
      language: { default: '' },
      content: { default: '' },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-code-embed]' }]
  },

  renderHTML({ HTMLAttributes }) {
    const { filePath, startLine, endLine, language, content, projectName } = HTMLAttributes
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-code-embed': '',
        class: 'code-embed rounded-lg border bg-[#1e1e2e] my-3 overflow-hidden',
      }),
      [
        'div',
        { class: 'flex items-center gap-2 px-3 py-1.5 bg-[#181825] text-[11px] text-[#6c7086] border-b border-[#313244]' },
        `📦 ${projectName || 'project'} / ${filePath}:${startLine}-${endLine}`,
      ],
      [
        'pre',
        { class: 'p-3 text-[12px] leading-6 text-[#cdd6f4] overflow-x-auto' },
        ['code', { class: `language-${language}` }, content || ''],
      ],
    ]
  },

  addCommands() {
    return {
      insertCodeEmbed:
        (attrs) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs,
          })
        },
    }
  },
})
