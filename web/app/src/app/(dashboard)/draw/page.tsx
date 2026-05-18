import { notFound } from 'next/navigation'

import DrawShell from './DrawShell'

// 必须 force-dynamic，否则 Next 静态渲染时 searchParams 是空对象，
// 旧的 ?engine= 入口检测不到。本页持有 chat / canvas 等动态交互，
// 静态化本来也无收益。
export const dynamic = 'force-dynamic'

// 旧的 ?engine=v2 / v3 / legacy 已停用 —— 命中即 404，硬切单引擎。
export default function DrawPage({ searchParams }: { searchParams?: { engine?: string } }) {
    if (searchParams?.engine) {
        notFound()
    }
    return <DrawShell />
}
