'use client'

import { useParams } from 'next/navigation'
import { SpaceShell } from './_components/SpaceShell'

export default function SpacePage() {
    const params = useParams()
    const projectId = params.id as string

    return (
        <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm">
            <SpaceShell projectId={projectId} />
        </div>
    )
}
