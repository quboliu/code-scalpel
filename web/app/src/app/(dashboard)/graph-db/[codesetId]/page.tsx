'use client'

import { useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'

export default function GraphDbCodesetPage() {
    const router = useRouter()
    const params = useParams()
    const codesetId = params.codesetId as string

    useEffect(() => {
        router.replace(`/codesets/${codesetId}/explorer`)
    }, [router, codesetId])

    return (
        <div className="flex items-center justify-center py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
        </div>
    )
}
