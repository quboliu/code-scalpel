import { Node, mergeAttributes } from '@tiptap/core'

export interface ExtractionBlockAttributes {
  extractionId: string | null
  extractionType: string
  summary: string
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    extractionBlock: {
      insertExtractionBlock: (attrs: ExtractionBlockAttributes) => ReturnType
    }
  }
}

export const ExtractionBlockExtension = Node.create({
  name: 'extractionBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      extractionId: { default: null },
      extractionType: { default: 'structure' },
      summary: { default: '' },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-extraction-block]' }]
  },

  renderHTML({ HTMLAttributes }) {
    const typeLabel = HTMLAttributes['data-extraction-type'] || HTMLAttributes.extractionType || 'unknown'
    const summary = HTMLAttributes.summary || ''
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-extraction-block': '',
        class: 'extraction-block rounded-lg border border-primary/20 bg-primary/5 p-3 my-3',
      }),
      [
        'div',
        { class: 'flex items-center gap-2 text-[12px]' },
        [
          'span',
          { class: 'font-medium text-primary' },
          `🧠 ${typeLabel} extraction`,
        ],
      ],
      ...(summary
        ? [['div', { class: 'text-[11px] text-muted-foreground mt-1' }, summary]]
        : []),
    ]
  },

  addCommands() {
    return {
      insertExtractionBlock:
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
