import { notFound } from 'next/navigation'

import DrawV3Page from './_v3/DrawV3Page'

// 旧的 ?engine=v2 / v3 / legacy 已停用 —— 命中即 404，硬切单引擎。
// 实际页面体仍由 _v3 渲染；commit 2 会把 _v3 提到 draw/ 根并去掉 V3 命名。
export default function DrawPage({ searchParams }: { searchParams?: { engine?: string } }) {
    if (searchParams?.engine) {
        notFound()
    }
    return <DrawV3Page />
}
