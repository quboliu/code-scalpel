import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'

import { I18nProvider } from '@/lib/i18n'
import zhMessages from '../../../messages/zh.json'
import type { StudioNode } from '@/lib/studio/store'

/**
 * T5-C #6 钉子：Studio FileTree 树语义与键盘导航。
 *  - role="tree"/"treeitem"、aria-level/aria-selected/aria-expanded；
 *  - roving tabindex（全树只有一个 tabIndex=0）；
 *  - ↑/↓ 移动、→ 展开/进子节点、← 收起/回父节点、Home/End、Enter/Space 选中/切换；
 *  - inline rename input 不被树快捷键劫持；
 *  - 搜索态按可见结果工作。
 */

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}))

import FileTree from '@/components/studio/FileTree'

const NODES: StudioNode[] = [
    { id: 'fld-1', parentId: null, kind: 'folder', name: 'Docs', updatedAt: '', sortOrder: 0 },
    { id: 'file-a', parentId: 'fld-1', kind: 'document', name: 'alpha', updatedAt: '', sortOrder: 0 },
    { id: 'file-b', parentId: null, kind: 'document', name: 'beta', updatedAt: '', sortOrder: 1 },
]

const spies = {
    onSelect: vi.fn(),
    onCreateDraft: vi.fn(),
    onCreateFolder: vi.fn(),
    onRename: vi.fn(),
    onDelete: vi.fn(),
    onMove: vi.fn(),
    onAddReference: vi.fn(),
}

function renderTree(props: Record<string, unknown> = {}) {
    return render(
        <NextIntlClientProvider locale="zh" messages={zhMessages as unknown as AbstractIntlMessages}>
            <I18nProvider>
                <FileTree
                    nodes={NODES}
                    loading={false}
                    selectedId={null}
                    onSelect={spies.onSelect}
                    onCreateDraft={spies.onCreateDraft}
                    onCreateFolder={spies.onCreateFolder}
                    onRename={spies.onRename}
                    onDelete={spies.onDelete}
                    onMove={spies.onMove}
                    onAddReference={spies.onAddReference}
                    {...props}
                />
            </I18nProvider>
        </NextIntlClientProvider>,
    )
}

function row(id: string): HTMLElement {
    const el = document.querySelector<HTMLElement>(`[role="treeitem"][data-node-id="${id}"]`)
    if (!el) throw new Error(`treeitem ${id} 不在 DOM 中`)
    return el
}

function treeEl(): HTMLElement {
    return screen.getByRole('tree', { name: '空间文件树' })
}

beforeEach(() => {
    Object.values(spies).forEach((spy) => spy.mockClear())
})

describe('T5-C #6 树语义', () => {
    it('tree/treeitem/aria-level/aria-selected/aria-expanded + roving tabindex', () => {
        renderTree()

        expect(screen.getByTestId('studio-tree-totals').textContent).toContain('2 个文件 · 1 个文件夹')
        const items = screen.getAllByRole('treeitem')
        // 初始未展开：只有根行（Docs 文件夹 + beta 文件）。
        expect(items.map((el) => el.getAttribute('data-node-id'))).toEqual(['fld-1', 'file-b'])
        expect(row('fld-1').getAttribute('aria-expanded')).toBe('false')
        expect(row('fld-1').getAttribute('aria-level')).toBe('1')
        expect(row('file-b').getAttribute('aria-level')).toBe('1')
        expect(row('file-b').getAttribute('aria-selected')).toBe('false')
        expect(row('file-b').hasAttribute('aria-expanded')).toBe(false)

        // roving tabindex：整棵树只有一个 tabIndex=0（默认第一行）。
        expect(items.filter((el) => el.tabIndex === 0)).toHaveLength(1)
        expect(row('fld-1').tabIndex).toBe(0)
        expect(row('file-b').tabIndex).toBe(-1)
    })

    it('shows every matching sibling when searching within a collapsed folder', () => {
        renderTree({ nodes: [...NODES, { ...NODES[1], id: 'second-alpha', name: 'alpha notes' }] })
        fireEvent.change(screen.getByPlaceholderText('搜索文件...'), { target: { value: 'alpha' } })
        expect(row('fld-1').getAttribute('aria-expanded')).toBe('true')
        expect(row('file-a')).toBeTruthy()
        expect(row('second-alpha')).toBeTruthy()
        expect(screen.queryByRole('treeitem', { name: /beta/ })).toBeNull()
    })

    it('aria-selected 跟随 selectedId', () => {
        renderTree({ selectedId: 'file-b' })
        expect(row('file-b').getAttribute('aria-selected')).toBe('true')
        expect(row('file-b').tabIndex).toBe(0) // roving 初始落到选中行
    })
})

describe('T5-C #6 键盘导航', () => {
    it('ArrowDown/ArrowUp 在可见节点间移动并转移焦点', () => {
        renderTree()
        const tree = treeEl()

        fireEvent.keyDown(tree, { key: 'ArrowDown' })
        expect(document.activeElement).toBe(row('file-b'))
        expect(row('file-b').tabIndex).toBe(0)
        expect(row('fld-1').tabIndex).toBe(-1)

        fireEvent.keyDown(tree, { key: 'ArrowDown' }) // 到底后停住
        expect(document.activeElement).toBe(row('file-b'))

        fireEvent.keyDown(tree, { key: 'ArrowUp' })
        expect(document.activeElement).toBe(row('fld-1'))
    })

    it('ArrowRight 展开目录再进第一个子节点；ArrowLeft 回父节点再收起', () => {
        renderTree()
        // 真实路径：焦点在 treeitem 行本体上，键事件从行冒泡到树容器。
        row('fld-1').focus()

        // 目录未展开 → 展开，焦点留在目录行。
        fireEvent.keyDown(row('fld-1'), { key: 'ArrowRight' })
        expect(row('fld-1').getAttribute('aria-expanded')).toBe('true')
        expect(row('file-a').getAttribute('aria-level')).toBe('2')
        expect(document.activeElement).toBe(row('fld-1'))

        // 已展开 → 移动到第一个子节点。
        fireEvent.keyDown(row('fld-1'), { key: 'ArrowRight' })
        expect(document.activeElement).toBe(row('file-a'))

        // 子节点 ← → 回父节点。
        fireEvent.keyDown(row('file-a'), { key: 'ArrowLeft' })
        expect(document.activeElement).toBe(row('fld-1'))

        // 父节点（展开中）← → 收起。
        fireEvent.keyDown(row('fld-1'), { key: 'ArrowLeft' })
        expect(row('fld-1').getAttribute('aria-expanded')).toBe('false')
        expect(screen.queryByRole('treeitem', { name: /alpha/ })).toBeNull()
    })

    it('Home/End 跳首/尾；Enter 选中文件；Space 切换目录展开', () => {
        renderTree()
        const tree = treeEl()

        fireEvent.keyDown(tree, { key: 'End' })
        expect(document.activeElement).toBe(row('file-b'))
        fireEvent.keyDown(tree, { key: 'Home' })
        expect(document.activeElement).toBe(row('fld-1'))

        // Space 在目录上：切换展开。
        fireEvent.keyDown(tree, { key: ' ' })
        expect(row('fld-1').getAttribute('aria-expanded')).toBe('true')

        // Enter 在文件上：选中。
        fireEvent.keyDown(tree, { key: 'End' })
        expect(document.activeElement).toBe(row('file-b'))
        fireEvent.keyDown(tree, { key: 'Enter' })
        expect(spies.onSelect).toHaveBeenCalledWith('file-b')
    })

    it('搜索态按可见结果导航', () => {
        renderTree()
        fireEvent.change(screen.getByPlaceholderText('搜索文件...'), { target: { value: 'beta' } })

        const items = screen.getAllByRole('treeitem')
        expect(items.map((el) => el.getAttribute('data-node-id'))).toEqual(['file-b'])

        // 唯一可见行成为 active；ArrowDown 不越界。
        fireEvent.keyDown(treeEl(), { key: 'ArrowDown' })
        expect(document.activeElement).toBe(row('file-b'))
        fireEvent.keyDown(treeEl(), { key: 'Enter' })
        expect(spies.onSelect).toHaveBeenCalledWith('file-b')
    })

    it('inline rename input 不被树快捷键劫持', () => {
        renderTree()
        // 行内 ✎ 按钮进入 inline edit（与右键菜单同一条 startEdit 路径）。
        fireEvent.click(within(row('file-b')).getByTitle('重命名'))

        const input = screen.getByDisplayValue('beta')
        expect(document.activeElement).toBe(input)

        // 树键在 input 内不生效：焦点留在 input，roving tabindex 不变。
        fireEvent.keyDown(input, { key: 'ArrowDown' })
        expect(document.activeElement).toBe(input)
        fireEvent.keyDown(input, { key: 'Home' })
        expect(document.activeElement).toBe(input)

        // Enter 提交重命名（走原逻辑），不是选中文件。
        fireEvent.keyDown(input, { key: 'Enter' })
        expect(spies.onRename).toHaveBeenCalledWith('file-b', 'beta')
        expect(spies.onSelect).not.toHaveBeenCalled()
    })
})
