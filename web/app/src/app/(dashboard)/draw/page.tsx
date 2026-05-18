import { notFound } from 'next/navigation'

import DrawShell from './DrawShell'

// 旧的 ?engine=v2 / v3 / legacy 已停用 —— 命中即 404，硬切单引擎。
export default function DrawPage({ searchParams }: { searchParams?: { engine?: string } }) {
    if (searchParams?.engine) {
        notFound()
    }
    return <DrawShell />
}
