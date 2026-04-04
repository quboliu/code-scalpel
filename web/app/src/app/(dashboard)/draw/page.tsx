'use client'

import React, { useEffect, useState } from 'react'
import '@excalidraw/excalidraw/index.css'

// Minimal test: just load Excalidraw to verify it works
function ExcalidrawLoader() {
    const [Comp, setComp] = useState<React.ComponentType<any> | null>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        import('@excalidraw/excalidraw')
            .then((mod) => {
                setComp(() => mod.Excalidraw)
            })
            .catch((err) => {
                setError(String(err))
            })
    }, [])

    if (error) {
        return (
            <div style={{ padding: 20, color: 'red' }}>
                <h2>Excalidraw Load Error</h2>
                <pre>{error}</pre>
            </div>
        )
    }

    if (!Comp) {
        return <div style={{ padding: 20 }}>Loading Excalidraw...</div>
    }

    return (
        <div style={{ height: '100%', width: '100%' }}>
            <Comp theme="light" />
        </div>
    )
}

export default function DrawPage() {
    return (
        <div style={{ height: 'calc(100vh - 3.5rem)' }}>
            <ExcalidrawLoader />
        </div>
    )
}
