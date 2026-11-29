import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { EditorView } from '@codemirror/view'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { ParadigmPeekProvider } from '@/components/paradigms/ParadigmPeekDrawer'
import { I18nProvider } from '@/lib/i18n'
import zhMessages from '../../../messages/zh.json'

/**
 * D6 回归钉子（task 202607120521）—— 「加载失败 → autosave 盲写覆盖真实文件」。
 *
 * 事故链（架构评审 0712 §6.4，我已在源码逐行坐实）：
 *
 *   StudioShell.tsx:254  commit('', 'external')          // 切文件先清空画布
 *   StudioShell.tsx:257  store.getContent(leaf).then(…)  // ← 没有 .catch
 *   realStore.ts:105     saveContent → 裸 PATCH
 *
 * getContent 一旦 reject，画布停在空字符串上，且**没有任何错误态**——状态栏甚至显示
 * 「无改动」。用户以为文件本来就是空的，一敲键盘，800ms 后 autosave 就把这个空内容
 * PATCH 上去，**真实文件被销毁**。
 *
 * 讽刺的是：切文件先清空（第 254 行）本身是上一个数据丢失 bug（D-7 excalidraw 内容污染）
 * 的修复。**上一个数据丢失 bug 的修复，亲手造出了下一个。** 这正说明该不变量必须收在
 * 共享层，而不是在调用点各打各的补丁。
 *
 * 严重性：这条路径**不需要攻击者**——一次网络抖动就够——而且销毁的是用户不可恢复的作品。
 * 评审把它排在 14 项里的第 11 位；我把它提进了第一波。
 */

// ——— 用 mock 隔离出 StudioShell 的写入契约。
const saveContent = vi.fn().mockResolvedValue(undefined)
const getContent = vi.fn()

vi.mock('@/lib/studio/getStore', () => ({
    getStudioStore: () => ({
        tree: vi.fn().mockResolvedValue([
            { id: 'doc-1', parentId: null, kind: 'document', name: 'my-precious-notes.md', refId: 'ref-1' },
        ]),
        getContent,
        saveContent,
        create: vi.fn(),
        rename: vi.fn(),
        remove: vi.fn(),
        move: vi.fn(),
        publish: vi.fn(),
    }),
}))

vi.mock('@/lib/studio/capabilities', () => ({
    fetchStudioVisionCapability: vi.fn().mockResolvedValue({ available: false }),
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}))

// 这条契约必须覆盖真实的 StudioShell + CodeMirror 输入链路；但把模块动态 import 放在
// 每个 it 内，会把首次编译/初始化计入 5 秒用例预算。Vitest 会在静态 import 前提升
// 上面的 vi.mock，因此 mock 边界保持不变，而冷启动只发生一次、也不再伪装成产品回归。
import StudioShell from '@/components/studio/StudioShell'

/** 拿到真实的 CodeMirror 视图并改写文档——这才是用户「敲键盘」的等价物。 */
function typeIntoEditor(text: string) {
    const host = document.querySelector('.cm-content')
    if (!host) throw new Error('测试前提不成立：CodeMirror 编辑器没有挂载，无法驱动输入路径')
    const view = EditorView.findFromDOM(host as HTMLElement)
    if (!view) throw new Error('测试前提不成立：拿不到 EditorView，输入路径未被真正驱动')
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } })
}

function renderShell(Shell: React.ComponentType) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(
        <NextIntlClientProvider locale="zh" messages={zhMessages as unknown as AbstractIntlMessages}>
            <I18nProvider>
                <QueryClientProvider client={queryClient}>
                    <ParadigmPeekProvider>
                        <Shell />
                    </ParadigmPeekProvider>
                </QueryClientProvider>
            </I18nProvider>
        </NextIntlClientProvider>,
    )
}

/**
 * autosave 是产品契约的一部分，但测试不能靠真实时间等待它发生。
 *
 * 原用例硬等 1200ms（超过 800ms autosave 窗口），再叠加 StudioShell 的动态加载与
 * CodeMirror 初始化；在并发 Vitest worker 被调度时会随机越过默认 5 秒限时。这里在
 * 用户输入前接管时钟，精确跨过生产的 800ms 窗口：既不缩短、不跳过 autosave 路径，
 * 也不会把 CI 的机器负载变成测试结果的一部分。
 */
async function advanceAutosaveWindow() {
    await act(async () => {
        await vi.advanceTimersByTimeAsync(800)
    })
}

describe('StudioShell —— 内容加载失败时绝不覆盖真实文件（D6）', () => {
    afterEach(() => {
        // Fake timers 是每个用例的局部测试装置；还原并卸载，避免影响同 worker 的其它 Studio 用例。
        cleanup()
        vi.clearAllTimers()
        vi.useRealTimers()
    })

    it('getContent 失败后，用户输入不得触发任何 saveContent', async () => {
        // 模拟网络抖动：内容加载失败。
        getContent.mockRejectedValue(new Error('network hiccup'))
        saveContent.mockClear()

        renderShell(StudioShell)

        // 选中那个文件，触发加载 → 失败。
        const file = await screen.findByRole('treeitem', { name: /my-precious-notes/ })
        fireEvent.click(file)

        // 必须出现明确的错误态——而不是骗人的「无改动」。
        await waitFor(() => {
            expect(screen.getByText(/加载失败|Failed to load/)).toBeTruthy()
        })

        // 现在用户开始输入（他以为这是个空文件）。
        // 必须驱动**真实的 CodeMirror 文档**：DOM 里那个 textarea 是 CM 的隐藏 IME 输入框，
        // 对它 fireEvent.change 打不到编辑器文档上，测试会**假绿**（我已实测踩过这个坑）。
        // 先接管时钟再输入，确保若实现退化，真实的 800ms autosave 回调会被完整执行。
        vi.useFakeTimers()
        typeIntoEditor('用户以为这是空文件，开始打字')
        await advanceAutosaveWindow()

        // —— 核心断言：**一次 saveContent 都不许发生**。
        // 修复前，这里会发生一次把空内容写上去的 PATCH，真实文件当场被销毁。
        expect(saveContent).not.toHaveBeenCalled()
    })

    it('加载成功时，正常的自动保存必须照旧工作（零功能损失）', async () => {
        getContent.mockResolvedValue('# 真实内容')
        saveContent.mockClear()

        renderShell(StudioShell)

        const file = await screen.findByRole('treeitem', { name: /my-precious-notes/ })
        fireEvent.click(file)

        await waitFor(() => {
            expect(getContent).toHaveBeenCalled()
        })

        // 加载成功后不该有错误态。
        expect(screen.queryByText(/加载失败|Failed to load/)).toBeNull()

        vi.useFakeTimers()
        typeIntoEditor('# 真实内容\n追加一行')
        await advanceAutosaveWindow()
        expect(saveContent).toHaveBeenCalledOnce()
    })
})
