'use client'

import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'next/navigation'
import { FusionParadigmCanvas } from '@/components/paradigms/FusionParadigmCanvas'
import { api } from '@/lib/api'

function selectedIds(value: string | null) {
    return Array.from(new Set((value ?? '').split(',').filter(Boolean)))
}

export default function ParadigmFusionPage() {
    const searchParams = useSearchParams()
    const ids = selectedIds(searchParams.get('ids'))
    const query = useQuery({
        queryKey: ['paradigms', 'fusion-sources', ids],
        queryFn: () => Promise.all(ids.map((id) => api.paradigms.get(id))),
        enabled: ids.length > 0,
    })
    return <FusionParadigmCanvas paradigms={query.data ?? []} />
}
