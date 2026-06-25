/**
 * UA Cards G2 Fn 子开关测试
 * 验收项：
 *   AC-1  Fn 按钮仅 symbol 档显示
 *   AC-2  flag=on 时 Function/Method 节点不被过滤（isFunctionSymbolKind 正确分类）
 *   AC-3  flag=off 时 Function/Method 节点被隐藏（通过 isFunctionSymbolKind 断言）
 */

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsDetailLevelToggle } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDetailLevelToggle'
import { isFunctionSymbolKind } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDetailLevel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

// ---------------------------------------------------------------------------
// isFunctionSymbolKind
// ---------------------------------------------------------------------------

describe('isFunctionSymbolKind', () => {
    it('返回 true 当 kind=Function', () => {
        expect(isFunctionSymbolKind('Function')).toBe(true)
    })

    it('返回 true 当 kind=Method', () => {
        expect(isFunctionSymbolKind('Method')).toBe(true)
    })

    it('返回 false 当 kind=Class', () => {
        expect(isFunctionSymbolKind('Class')).toBe(false)
    })

    it('返回 false 当 kind=Struct', () => {
        expect(isFunctionSymbolKind('Struct')).toBe(false)
    })

    it('返回 false 当 kind=Interface', () => {
        expect(isFunctionSymbolKind('Interface')).toBe(false)
    })

    it('返回 false 当 kind=Variable', () => {
        expect(isFunctionSymbolKind('Variable')).toBe(false)
    })

    it('返回 false 当 kind 为空字符串', () => {
        expect(isFunctionSymbolKind('')).toBe(false)
    })

    it('返回 false 当 kind=Symbol（通用兜底）', () => {
        expect(isFunctionSymbolKind('Symbol')).toBe(false)
    })
})

// ---------------------------------------------------------------------------
// CardsDetailLevelToggle Fn 按钮渲染逻辑
// ---------------------------------------------------------------------------

describe('CardsDetailLevelToggle Fn 子开关', () => {
    const locale = getCardsLocale('zh')

    it('detailLevel=file 时不渲染 Fn 按钮（即使传了 showFunctions）', () => {
        const onToggle = vi.fn()
        render(
            <CardsDetailLevelToggle
                locale={locale}
                detailLevel="file"
                onChange={vi.fn()}
                showFunctions={true}
                onToggleFunctions={onToggle}
            />,
        )
        expect(screen.queryByTestId('ua-cards-fn-toggle')).toBeNull()
    })

    it('detailLevel=symbol 且 showFunctions/onToggleFunctions 均未传时不渲染 Fn 按钮', () => {
        render(
            <CardsDetailLevelToggle
                locale={locale}
                detailLevel="symbol"
                onChange={vi.fn()}
            />,
        )
        expect(screen.queryByTestId('ua-cards-fn-toggle')).toBeNull()
    })

    it('detailLevel=symbol 且传入 showFunctions=true + onToggleFunctions 时渲染 Fn 按钮（on 状态）', () => {
        const onToggle = vi.fn()
        render(
            <CardsDetailLevelToggle
                locale={locale}
                detailLevel="symbol"
                onChange={vi.fn()}
                showFunctions={true}
                onToggleFunctions={onToggle}
            />,
        )
        const btn = screen.getByTestId('ua-cards-fn-toggle')
        expect(btn).not.toBeNull()
        expect(btn.getAttribute('aria-pressed')).toBe('true')
        expect(btn.textContent).toBe(locale.detailLevel.fn)
    })

    it('detailLevel=symbol 且 showFunctions=false 时渲染 Fn 按钮（off 状态）', () => {
        const onToggle = vi.fn()
        render(
            <CardsDetailLevelToggle
                locale={locale}
                detailLevel="symbol"
                onChange={vi.fn()}
                showFunctions={false}
                onToggleFunctions={onToggle}
            />,
        )
        const btn = screen.getByTestId('ua-cards-fn-toggle')
        expect(btn.getAttribute('aria-pressed')).toBe('false')
    })

    it('点击 Fn 按钮触发 onToggleFunctions 回调', () => {
        const onToggle = vi.fn()
        render(
            <CardsDetailLevelToggle
                locale={locale}
                detailLevel="symbol"
                onChange={vi.fn()}
                showFunctions={true}
                onToggleFunctions={onToggle}
            />,
        )
        fireEvent.click(screen.getByTestId('ua-cards-fn-toggle'))
        expect(onToggle).toHaveBeenCalledOnce()
    })

    it('detailLevel=custom 时不渲染 Fn 按钮', () => {
        render(
            <CardsDetailLevelToggle
                locale={locale}
                detailLevel="custom"
                onChange={vi.fn()}
                showFunctions={true}
                onToggleFunctions={vi.fn()}
            />,
        )
        expect(screen.queryByTestId('ua-cards-fn-toggle')).toBeNull()
    })
})
