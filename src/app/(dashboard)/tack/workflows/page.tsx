'use client'

// Workflows 已并入 Skills（执行模式 = 策略）；保留旧链接 301 语义的客户端重定向。
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function WorkflowsRedirect() {
    const router = useRouter()
    useEffect(() => {
        router.replace('/tack/skills?mode=strategy')
    }, [router])
    return null
}
