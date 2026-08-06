import { render, waitFor } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'

import { MarkdownEditor } from '@/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor'

describe('markdown live render', () => {
    test('renders semantic tags for markdown preview styles', async () => {
        // 覆盖 v2 验收硬要求第 2 条：13 个真语义标签
        const markdown = `# 标题一

## 标题二

**粗体** *斜体* 和 \`内联代码\` 和 ~~删除线~~

| a | b |
|---|---|
| 1 | 2 |

> 引用块

- 无序列表项
- 第二项

\`\`\`text
代码块第一行
代码块第二行
\`\`\`
`

        const { container } = render(
            <MarkdownEditor
                projectId="project-1"
                path="notes/one.md"
                content={markdown}
                draft={markdown}
                setDraft={vi.fn()}
                mode="live"
            />
        )

        await waitFor(() => {
            // headings
            expect(container.querySelector('h1')).toBeTruthy()
            expect(container.querySelector('h2')).toBeTruthy()
            // marks
            expect(container.querySelector('strong')).toBeTruthy()
            expect(container.querySelector('em')).toBeTruthy()
            expect(container.querySelector('code')).toBeTruthy()
            expect(container.querySelector('del')).toBeTruthy()
            // code block
            expect(container.querySelector('pre')).toBeTruthy()
            // table family
            expect(container.querySelector('table')).toBeTruthy()
            expect(container.querySelector('tr')).toBeTruthy()
            expect(container.querySelector('td')).toBeTruthy()
            // list family
            expect(container.querySelector('ul')).toBeTruthy()
            expect(container.querySelector('li')).toBeTruthy()
            // blockquote
            expect(container.querySelector('blockquote')).toBeTruthy()
        })
    })
})
