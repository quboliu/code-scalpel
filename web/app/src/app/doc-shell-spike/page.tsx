'use client'

import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api'
import { DocWorkbenchShell } from '@/components/doc-workbench/DocWorkbenchShell'

const SAMPLE = `# 重构方案：代码手术刀

这是 S-3 对话流验证。在右侧 AI 助手里下达创作指令，AI 会生成 proposal，
卡内预览后可**采纳**或拒绝；采纳即把新内容回写到这里。

## 试试看

- 在右栏输入「为这个文档写一段 100 字以内的项目简介」
- 等待 AI 生成提案，预览后点「采纳」
`

export default function DocShellSpikePage() {
    const [docId, setDocId] = useState<string | null>(null)
    const [value, setValue] = useState(SAMPLE)
    const [err, setErr] = useState<string | null>(null)
    const initOnce = useRef(false)

    useEffect(() => {
        if (initOnce.current) return
        initOnce.current = true
        ;(async () => {
            try {
                const res = await api.docCreation.createDraft({ title: 'S-3 验证文档', markdown: SAMPLE })
                setDocId(res.document.id)
                setValue(res.document.markdown ?? SAMPLE)
            } catch (e) {
                setErr(e instanceof Error ? e.message : String(e))
            }
        })()
    }, [])

    if (err) {
        return <div className="p-8 text-sm text-rose-600">初始化失败：{err}（请确认已登录，localStorage.token 存在）</div>
    }
    if (!docId) {
        return <div className="p-8 text-sm text-neutral-400">创建验证文档中…</div>
    }

    const badge = (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-600">
            已保存
        </span>
    )

    return (
        <DocWorkbenchShell
            title="S-3 验证文档"
            value={value}
            onChange={setValue}
            documentId={docId}
            onDocumentUpdated={setValue}
            saveBadge={badge}
        />
    )
}
