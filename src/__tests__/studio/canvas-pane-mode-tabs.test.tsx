import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'

import { I18nProvider } from '@/lib/i18n'
import zhMessages from '../../../messages/zh.json'
import type { StudioNode } from '@/lib/studio/store'

/**
 * T5-C 钉子（P27 内容件）：
 *  - #13 模式切换完整 tab 语义：tablist/tab/tabpanel、aria-selected/aria-controls/
 *    aria-labelledby、←/→ 循环切换、Home/End 跳首尾；只改 mode，不引入 open-file tabs。
 *  - #4 空态增强：一句话定位 + 新建 CTA（复用 onCreateDraft）+ 上传说明 + 快捷键卡。
 *  - #8 aiBusy 角标：annotationsProcessing 时画布出现不遮挡操作的状态角标。
 */

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}))

// 隔离重型编辑器/覆盖层：本文件只钉 CanvasPane 的 tab 语义与空态，不测各编辑器本体。
vi.mock('@/components/studio/editors/MarkdownEditor', () => ({ default: () => null }))
vi.mock('@/components/studio/MarkdownOutline', () => ({ MarkdownOutline: () => null }))
vi.mock('@/components/studio/MarkdownStyleMenu', () => ({ MarkdownStyleMenu: () => null }))
vi.mock('@/components/studio/editors/MermaidPreview', () => ({ default: () => null }))
vi.mock('@/components/studio/editors/ServerRenderPreview', () => ({ default: () => null }))
vi.mock('@/components/studio/editors/GraphvizPreview', () => ({ default: () => null }))
vi.mock('@/components/studio/editors/MarkmapPreview', () => ({ default: () => null }))
vi.mock('@/components/studio/editors/ExcalidrawBoard', () => ({ default: () => null }))
vi.mock('@/components/studio/editors/DrawioBoard', () => ({ default: () => null }))
vi.mock('@/components/studio/AnnotationOverlay', () => ({ default: () => null }))
vi.mock('@/components/studio/SelectionToChat', () => ({ default: () => null }))
vi.mock('@/app/(dashboard)/codesets/[id]/space/_components/editors/CsvEditor', () => ({ CsvEditor: () => null }))
vi.mock('@/app/(dashboard)/codesets/[id]/space/_components/editors/ImageViewer', () => ({ ImageViewer: () => null }))
vi.mock('@/components/paradigms/ParadigmSoulStrip', () => ({ ParadigmSoulStrip: () => null }))

import CanvasPane from '@/components/studio/CanvasPane'

function renderCanvas(props: Record<string, unknown> = {}) {
    return render(
        <NextIntlClientProvider locale="zh" messages={zhMessages as unknown as AbstractIntlMessages}>
            <I18nProvider>
                <CanvasPane
                    node={null}
                    value=""
                    commitMeta={{ origin: 'external', revision: 0 }}
                    onChange={() => {}}
                    annotations={[]}
                    onCommitAnnotation={() => {}}
                    saveState="idle"
                    onSaveNow={() => {}}
                    onReloadContent={() => {}}
                    {...props}
                />
            </I18nProvider>
        </NextIntlClientProvider>,
    )
}

function docNode(overrides: Partial<StudioNode> = {}): StudioNode {
    return { id: 'doc-1', parentId: null, kind: 'document', name: 'note', updatedAt: '', sortOrder: 0, ...overrides }
}

describe('T5-C #13 模式 tab 完整语义', () => {
    it('markdown：tablist 有可访问名，tab 带 aria-selected/aria-controls，tabpanel 回指当前 tab', () => {
        renderCanvas({ node: docNode() })

        const tablist = screen.getByRole('tablist', { name: '画布视图模式' })
        expect(tablist).toBeTruthy()

        const tabs = screen.getAllByRole('tab')
        expect(tabs.map((t) => t.textContent)).toEqual(['源码', 'Live', '阅读'])
        expect(tabs[0].getAttribute('aria-selected')).toBe('true')
        expect(tabs[1].getAttribute('aria-selected')).toBe('false')
        const panel = screen.getByRole('tabpanel')
        // 动态关系断言（不钉字面 id）：tab → panel、panel → 当前 tab 双向闭合，id 唯一非空。
        for (const tab of tabs) {
            expect(tab.getAttribute('aria-controls')).toBe(panel.id)
            expect(tab.id).toBeTruthy()
        }
        expect(new Set(tabs.map((t) => t.id)).size).toBe(tabs.length)
        expect(panel.id).toBeTruthy()
        expect(panel.getAttribute('aria-labelledby')).toBe(tabs[0].id)
        // roving tabindex：只有当前 tab 在 tab 序里。
        expect(tabs[0].tabIndex).toBe(0)
        expect(tabs[1].tabIndex).toBe(-1)
    })

    it('方向键：ArrowRight/Left 循环切换，Home/End 跳首尾，只改 mode', () => {
        renderCanvas({ node: docNode() })
        const tablist = screen.getByRole('tablist')
        const tabId = (name: string) => screen.getByRole('tab', { name }).id

        fireEvent.keyDown(tablist, { key: 'ArrowRight' })
        expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tabId('Live'))
        expect(document.activeElement?.id).toBe(tabId('Live'))

        fireEvent.keyDown(tablist, { key: 'ArrowRight' })
        fireEvent.keyDown(tablist, { key: 'ArrowRight' }) // 循环回第一个
        expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tabId('源码'))

        fireEvent.keyDown(tablist, { key: 'ArrowLeft' }) // 向前循环到最后
        expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tabId('阅读'))

        fireEvent.keyDown(tablist, { key: 'Home' })
        expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tabId('源码'))
        fireEvent.keyDown(tablist, { key: 'End' })
        expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tabId('阅读'))

        // 没有引入 open-file tabs：DOM 中不存在文件级 tab。
        expect(screen.getAllByRole('tab')).toHaveLength(3)
    })

    it('DSL / visual / csv 模式同样走 tab 语义；单模式不造假 tab', () => {
        const { unmount } = renderCanvas({
            node: docNode({ id: 'd-1', kind: 'diagram', engine: 'mermaid', name: 'flow' }),
        })
        expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['源码', '预览'])
        unmount()

        const second = renderCanvas({
            node: docNode({ id: 'v-1', kind: 'diagram', engine: 'excalidraw', name: 'board' }),
        })
        expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['编辑', '预览'])
        second.unmount()

        renderCanvas({
            node: docNode({ id: 'c-1', name: 'data.csv', spaceFileKind: 'csv', spacePath: 'data.csv' }),
        })
        const tabs = screen.getAllByRole('tab')
        expect(tabs.map((t) => t.textContent)).toEqual(['表格', '文本'])
        expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tabs[0].id)
        fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' })
        expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tabs[1].id)
    })
})

describe('T5-C #4 空态增强', () => {
    it('未选文件：定位语 + 新建 CTA（复用 onCreateDraft）+ 上传说明 + 快捷键卡', () => {
        const onCreateDraft = vi.fn().mockResolvedValue(null)
        renderCanvas({ node: null, onCreateDraft })

        expect(screen.getByText('画布空着')).toBeTruthy()
        expect(screen.getByText(/从左侧选择一个文件继续/)).toBeTruthy()
        // 上传只做说明，不放看似可点的假上传 CTA。
        expect(screen.getByText('上传文件请使用左侧资产栏。')).toBeTruthy()
        expect(screen.queryByRole('button', { name: /上传/ })).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: '新建文档' }))
        expect(onCreateDraft).toHaveBeenCalledWith(null, 'markdown')
        fireEvent.click(screen.getByRole('button', { name: '新建 Mermaid 图' }))
        expect(onCreateDraft).toHaveBeenCalledWith(null, 'mermaid')
        fireEvent.click(screen.getByRole('button', { name: '新建白板' }))
        expect(onCreateDraft).toHaveBeenCalledWith(null, 'excalidraw')

        const card = screen.getByTestId('studio-empty-shortcuts')
        expect(card.textContent).toContain('⌘K / Ctrl+K')
        expect(card.textContent).toContain('⌘L / Ctrl+L')
        expect(card.textContent).toContain('?')
    })
})

describe('T5-C #8 aiBusy 状态角标', () => {
    it('annotationsProcessing=true 时画布出现角标，false 时消失', () => {
        const { rerender } = render(
            <NextIntlClientProvider locale="zh" messages={zhMessages as unknown as AbstractIntlMessages}>
                <I18nProvider>
                    <CanvasPane
                        node={docNode()}
                        value=""
                        commitMeta={{ origin: 'external', revision: 0 }}
                        onChange={() => {}}
                        annotations={[]}
                        onCommitAnnotation={() => {}}
                        annotationsProcessing={true}
                        saveState="idle"
                        onSaveNow={() => {}}
                        onReloadContent={() => {}}
                    />
                </I18nProvider>
            </NextIntlClientProvider>,
        )
        const badge = screen.getByTestId('studio-ai-busy-badge')
        expect(badge.textContent).toContain('AI 生成中')
        expect(badge.className).toContain('pointer-events-none') // 不遮挡操作

        rerender(
            <NextIntlClientProvider locale="zh" messages={zhMessages as unknown as AbstractIntlMessages}>
                <I18nProvider>
                    <CanvasPane
                        node={docNode()}
                        value=""
                        commitMeta={{ origin: 'external', revision: 0 }}
                        onChange={() => {}}
                        annotations={[]}
                        onCommitAnnotation={() => {}}
                        annotationsProcessing={false}
                        saveState="idle"
                        onSaveNow={() => {}}
                        onReloadContent={() => {}}
                    />
                </I18nProvider>
            </NextIntlClientProvider>,
        )
        expect(screen.queryByTestId('studio-ai-busy-badge')).toBeNull()
    })
})
