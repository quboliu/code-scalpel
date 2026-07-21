import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'

import { I18nProvider } from '@/lib/i18n'
import zhMessages from '../../../messages/zh.json'
import type { StudioNode } from '@/lib/studio/store'

/**
 * T5-D FileTree 删除确认迁移钉子：
 *  - 删除按钮触发共享 ConfirmDialog（危险确认，描述含节点名），不再是行内 check/cancel。
 *  - 确认才调用 props.onDelete(node.id)；取消/关闭不调用。
 *  - readOnly + allowDelete 的 Space 语义保持：只读页仍可删除。
 *  - readOnly 且未 allowDelete：不显示删除入口。
 */

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}))

import FileTree from '@/components/studio/FileTree'

const NODES: StudioNode[] = [
    { id: 'fld-1', parentId: null, kind: 'folder', name: 'Docs', updatedAt: '', sortOrder: 0 },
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

beforeEach(() => {
    Object.values(spies).forEach((spy) => spy.mockClear())
})

describe('T5-D FileTree 删除确认（ConfirmDialog）', () => {
    it('删除按钮触发危险确认对话框，描述含节点名；确认才调用 onDelete', () => {
        renderTree()
        fireEvent.click(within(row('file-b')).getByTitle('删除'))

        const dialog = screen.getByRole('dialog', { name: '确认删除' })
        expect(dialog.textContent).toContain('beta')
        expect(spies.onDelete).not.toHaveBeenCalled()

        fireEvent.click(within(dialog).getByRole('button', { name: '删除' }))
        expect(spies.onDelete).toHaveBeenCalledTimes(1)
        expect(spies.onDelete).toHaveBeenCalledWith('file-b')
        // 确认后对话框关闭。
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('取消不调用 onDelete，对话框关闭', () => {
        renderTree()
        fireEvent.click(within(row('file-b')).getByTitle('删除'))

        const dialog = screen.getByRole('dialog', { name: '确认删除' })
        fireEvent.click(within(dialog).getByRole('button', { name: '取消' }))

        expect(spies.onDelete).not.toHaveBeenCalled()
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('readOnly + allowDelete（Space 语义）：删除入口仍在，确认走同一对话框', () => {
        renderTree({ readOnly: true, allowDelete: true })
        // readOnly 隐藏重命名，但保留删除。
        expect(within(row('file-b')).queryByTitle('重命名')).toBeNull()
        fireEvent.click(within(row('file-b')).getByTitle('删除'))

        const dialog = screen.getByRole('dialog', { name: '确认删除' })
        fireEvent.click(within(dialog).getByRole('button', { name: '删除' }))
        expect(spies.onDelete).toHaveBeenCalledWith('file-b')
    })

    it('readOnly 且未 allowDelete：不显示删除入口', () => {
        renderTree({ readOnly: true, allowDelete: false })
        expect(within(row('file-b')).queryByTitle('删除')).toBeNull()
    })
})
