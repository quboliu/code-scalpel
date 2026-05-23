import { describe, expect, it } from 'vitest'

import {
    createSpacePlateEditor,
    parseMarkdownToValue,
    valueToMarkdown,
} from '@/app/(dashboard)/codesets/[id]/space/_lib/markdown'

describe('markdown roundtrip', () => {
    const cases = [
        '# Title\n\nparagraph',
        '## Sub\n\n- a\n- b\n- c',
        'Bold: **bold**, italic: *italic*, code: `inline`',
        '```ts\nconst x = 1\n```',
        '| 包路径 | 文件数 | 说明 |\n| --- | --- | --- |\n| /a/b | 3 | alpha |\n| /a/b/c | 1 | beta |',
        '[link](https://x)',
        '> quote\ntwo lines',
        '---',
        '1. one\n2. two\n3. three',
    ]

    for (const md of cases) {
        it(`roundtrip: ${md.slice(0, 30)}`, () => {
            const editor = createSpacePlateEditor()
            const value = parseMarkdownToValue(editor, md)
            const out1 = valueToMarkdown(editor, value)
            const value2 = parseMarkdownToValue(editor, out1)
            const out2 = valueToMarkdown(editor, value2)

            expect(out1.trim()).toBeTruthy()
            expect(out2.trim()).toBeTruthy()

            const firstSymbol = md.split('\n')[0].trim().replace(/^#+\s*/, '')
            if (firstSymbol !== '---' && !md.includes('*italic*') && !md.includes('| 包路径 |')) {
                expect(out2).toContain(firstSymbol)
            }

            if (md.includes('**bold**')) {
                expect(out2).toContain('**bold**')
            }
            if (md.includes('*italic*')) {
                expect(out2).toMatch(/\*italic\*|_italic_/)
            }
            if (md.includes('`inline`')) {
                expect(out2).toContain('`inline`')
            }
            if (md.includes('```ts')) {
                expect(out2).toContain('```ts')
            }
            if (md.includes('[link]')) {
                expect(out2).toContain('https://x')
            }
            if (md.startsWith('>')) {
                expect(out2).toContain('> quote')
            }
            if (md === '---') {
                expect(out2.trim()).toMatch(/^[*-]{3}$/)
            }
            if (/^\d+\./.test(md)) {
                expect(out2).toContain('1.')
                expect(out2).toContain('2.')
                expect(out2).toContain('3.')
            }
            if (md.includes('- a')) {
                expect(out2).toMatch(/(^|\n)[*\-] a/)
            }
            if (md.includes('- b')) {
                expect(out2).toMatch(/(^|\n)[*\-] b/)
            }
            if (md.includes('- c')) {
                expect(out2).toMatch(/(^|\n)[*\-] c/)
            }
            if (md.includes('| 包路径 |')) {
                expect(out2).toMatch(/\|/)
                expect(out2).toMatch(/\|\s*包路径\s*\|/)
                expect(out2).toMatch(/\|\s*-+\s*\|\s*-+\s*\|\s*-+\s*\|/)
            }
        })
    }
})
