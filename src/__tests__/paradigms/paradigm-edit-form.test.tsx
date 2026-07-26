import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ParadigmEditForm } from '@/modules/paradigms/components/ParadigmEditForm'
import type { Paradigm } from '@/lib/api'

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({ locale: 'en', t: (key: string) => key }),
}))

const PARADIGM = {
    id: 'paradigm-1',
    owner_id: 'owner-1',
    title: 'Test paradigm',
    summary: 'Summary',
    body_markdown: '# Body',
    applicability: 'apply here',
    target_kind: 'codeset',
    origin: 'user',
    user_edited: false,
    updated_at: '2026-07-20T00:00:00Z',
} as unknown as Paradigm

function renderForm(onDirtyChange?: (dirty: boolean) => void) {
    return render(
        <ParadigmEditForm
            paradigm={PARADIGM}
            busy={false}
            onCancel={() => {}}
            onSave={() => {}}
            onDirtyChange={onDirtyChange}
        />,
    )
}

describe('ParadigmEditForm (T9-B #5)', () => {
    it('dirty 在表单内逐字段比对计算：改动上报 true，还原上报 false', () => {
        const onDirtyChange = vi.fn()
        renderForm(onDirtyChange)

        // 初始干净。
        expect(onDirtyChange).toHaveBeenLastCalledWith(false)

        fireEvent.change(screen.getByLabelText('paradigms.fields.title'), { target: { value: 'Changed' } })
        expect(onDirtyChange).toHaveBeenLastCalledWith(true)

        // 还原回初值 → 干净。
        fireEvent.change(screen.getByLabelText('paradigms.fields.title'), { target: { value: 'Test paradigm' } })
        expect(onDirtyChange).toHaveBeenLastCalledWith(false)

        // 任一字段（正文）偏离即 dirty。
        fireEvent.change(screen.getByLabelText('paradigms.fields.bodyMarkdown'), { target: { value: '# Body v2' } })
        expect(onDirtyChange).toHaveBeenLastCalledWith(true)
    })

    it('onDirtyChange 为可选 prop：不传也能正常编辑提交', () => {
        const onSave = vi.fn()
        render(
            <ParadigmEditForm paradigm={PARADIGM} busy={false} onCancel={() => {}} onSave={onSave} />,
        )
        fireEvent.change(screen.getByLabelText('paradigms.fields.title'), { target: { value: 'Changed' } })
        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.save' }))
        expect(onSave).toHaveBeenCalledTimes(1)
    })

    it('进入表单时焦点落在首字段（title）', () => {
        renderForm()
        expect(document.activeElement).toBe(screen.getByLabelText('paradigms.fields.title'))
    })

    it('保存错误以 role=alert 呈现', () => {
        render(
            <ParadigmEditForm paradigm={PARADIGM} busy={false} error="save failed" onCancel={() => {}} onSave={() => {}} />,
        )
        expect(screen.getByRole('alert').textContent).toBe('save failed')
    })
})
