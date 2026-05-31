'use client'

import { useState } from 'react'
import { DocWorkbenchShell } from '@/components/doc-workbench/DocWorkbenchShell'

const SAMPLE = `# 重构方案：代码手术刀

这是 IA-1 外壳的布局验证。文档是**绝对主角**，AI 助手是唯一副栏，其余次要项收进顶栏抽屉。

## 设计要点

- 文档主区限定行宽、居中、书感留白
- 视图模式：*Live Preview* / *Source* / *Reading* 三档切换
- 右栏 AI 助手默认展开，可一键收起让文档独占全宽

### 待接入

- 对话流（S-3）
- @ 上下文托盘（S-4）
- 行内 diff 评审（S-5）

> 这一切片只验证骨架与布局，业务逻辑在后续切片接入。
`

export default function DocShellSpikePage() {
    const [value, setValue] = useState(SAMPLE)
    const badge = (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-600">
            已保存
        </span>
    )
    return <DocWorkbenchShell title="重构方案：代码手术刀" value={value} onChange={setValue} saveBadge={badge} />
}
