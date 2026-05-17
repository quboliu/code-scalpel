import LegacyDrawPage from './_legacy/LegacyDrawPage'
import DrawV2Page from './_v2/DrawV2Page'
import DrawV3Page from './_v3/DrawV3Page'

type SearchParams = { engine?: string }

// V3 是默认；?engine=v2 回退到 V2；?engine=legacy 回退到 V1。
// 见 docs/change/202605172145-draw-v3-agent-redesign/03-design.md §9 兼容性影响。
export default function DrawPage({ searchParams }: { searchParams?: SearchParams }) {
    const engine = searchParams?.engine

    if (engine === 'legacy') {
        return <LegacyDrawPage />
    }
    if (engine === 'v2') {
        return <DrawV2Page />
    }

    return <DrawV3Page />
}
