import { Node, mergeAttributes } from '@tiptap/core'

export interface DocLinkAttributes {
  templateId: string | null
  title: string
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    docLink: {
      insertDocLink: (attrs: DocLinkAttributes) => ReturnType
    }
  }
}

export const DocLinkExtension = Node.create({
  name: 'docLink',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      templateId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-template-id'),
        renderHTML: (attributes) => ({ 'data-template-id': attributes.templateId }),
      },
      title: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-title') || element.textContent?.replace(/^\[\[|\]\]$/g, ''),
        renderHTML: (attributes) => ({ 'data-title': attributes.title }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-doc-link]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-doc-link': '',
        class: 'doc-link inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-primary bg-primary/10 cursor-pointer hover:bg-primary/20 transition-colors text-[13px] font-medium',
      }),
      `[[${HTMLAttributes['data-title'] || ''}]]`,
    ]
  },

  addCommands() {
    return {
      insertDocLink:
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
