// FPS 计数（复用 V2GraphView 的 rAF 滑窗实现，D10 帧率闸门用）。
import { useEffect, useRef, useState } from 'react'

export function useFpsMeter(enabled: boolean): number {
    const [fps, setFps] = useState(0)
    const frames = useRef<number[]>([])
    const lastPublish = useRef(0)

    useEffect(() => {
        if (!enabled) {
            frames.current = []
            lastPublish.current = 0
            setFps(0)
            return
        }
        let frameId = 0
        const tick = (timestamp: number) => {
            const windowStart = timestamp - 1000
            const nextFrames = frames.current.filter((value) => value >= windowStart)
            nextFrames.push(timestamp)
            frames.current = nextFrames
            if (timestamp - lastPublish.current >= 250) {
                const duration = nextFrames[nextFrames.length - 1] - nextFrames[0]
                setFps(duration > 0 ? Math.round(((nextFrames.length - 1) * 1000) / duration) : 0)
                lastPublish.current = timestamp
            }
            frameId = requestAnimationFrame(tick)
        }
        frameId = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(frameId)
    }, [enabled])

    return fps
}
