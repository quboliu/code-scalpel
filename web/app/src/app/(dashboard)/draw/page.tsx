import LegacyDrawPage from './_legacy/LegacyDrawPage'
import DrawV2Page from './_v2/DrawV2Page'

type SearchParams = { engine?: string }

export default function DrawPage({ searchParams }: { searchParams?: SearchParams }) {
    const engine = searchParams?.engine

    if (engine === 'legacy') {
        return <LegacyDrawPage />
    }

    return <DrawV2Page />
}
