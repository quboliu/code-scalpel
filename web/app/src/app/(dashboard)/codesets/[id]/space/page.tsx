'use client'

import { useParams } from 'next/navigation'
import { SpaceShell } from './_components/SpaceShell'

export default function SpacePage() {
    const params = useParams()
    const projectId = params.id as string

    return <SpaceShell projectId={projectId} />
}
