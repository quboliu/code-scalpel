'use client'

import { DrawingWorkspace } from '@/components/drawing-agent/DrawingWorkspace'

export default function DrawPage() {
    return (
        <div className="h-[calc(100vh-3.5rem)]">
            <DrawingWorkspace />
        </div>
    )
}
