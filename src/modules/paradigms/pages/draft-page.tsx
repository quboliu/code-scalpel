'use client'

import { useSearchParams } from 'next/navigation'
import { ParadigmDraftCanvas } from '@/components/paradigms/ParadigmDraftCanvas'
import { safeRedirect } from '@/lib/safeRedirect'
import { parseCanvasAssets, resolveDraftSelection } from '@/modules/paradigms/draft-navigation'

// 保留旧导出路径，兼容既有引用与测试。
export { parseCanvasAssets }

export default function ParadigmDraftPage() {
    const searchParams = useSearchParams()
    // from 只接受站内相对路径；外链/伪协议/空值一律回落 /paradigms。
    const backHref = safeRedirect(searchParams.get('from'), '/paradigms')
    const { assets, handoffFailed } = resolveDraftSelection({
        assets: searchParams.get('assets'),
        selectionKey: searchParams.get('selection_key'),
    })
    return <ParadigmDraftCanvas assets={assets} backHref={backHref} handoffFailed={handoffFailed} />
}
