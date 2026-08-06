import { fireEvent, render, screen } from '@testing-library/react'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import zhMessages from '../../../messages/zh.json'
import { I18nProvider } from '@/lib/i18n'
import {
    ParadigmEditGate,
    requiresParadigmEditConfirmation,
} from '@/modules/paradigms/components/ParadigmEditGate'

vi.mock('next/navigation', async () => {
    const actual = await vi.importActual<typeof import('next/navigation')>('next/navigation')
    return {
        ...actual,
        useRouter: () => ({ refresh: vi.fn() }),
    }
})

function renderGate(origin: 'system' | 'user' | 'fusion', onBeginEdit = vi.fn()) {
    render(
        <NextIntlClientProvider locale="zh" messages={zhMessages as unknown as AbstractIntlMessages}>
            <I18nProvider>
                <ParadigmEditGate origin={origin} onBeginEdit={onBeginEdit} />
            </I18nProvider>
        </NextIntlClientProvider>,
    )
    return onBeginEdit
}

describe('范式详情页系统出身编辑确认', () => {
    it('只对 system 出身要求确认', () => {
        expect(requiresParadigmEditConfirmation('system')).toBe(true)
        expect(requiresParadigmEditConfirmation('user')).toBe(false)
        expect(requiresParadigmEditConfirmation('fusion')).toBe(false)
    })

    it('点击系统范式编辑先展示明确后果，确认后才进入编辑', () => {
        const onBeginEdit = renderGate('system')

        fireEvent.click(screen.getByRole('button', { name: '编辑' }))

        expect(onBeginEdit).not.toHaveBeenCalled()
        expect(screen.getByRole('dialog')).toBeTruthy()
        expect(screen.getByText('编辑后，后续自动更新将改为出草稿待你确认')).toBeTruthy()

        fireEvent.click(screen.getByRole('button', { name: '继续编辑' }))
        expect(onBeginEdit).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('手创范式无需确认即可进入编辑', () => {
        const onBeginEdit = renderGate('user')

        fireEvent.click(screen.getByRole('button', { name: '编辑' }))

        expect(onBeginEdit).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('dialog')).toBeNull()
    })
})
