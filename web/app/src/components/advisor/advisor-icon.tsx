'use client'

import { Sparkles } from 'lucide-react'
import { useAdvisorStore } from '@/stores/useAdvisorStore'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

type IconState = 'idle' | 'thinking' | 'has-response' | 'inactive'

function useIconState(): IconState {
    const stream = useAdvisorStore((s) => s.stream)
    const messages = useAdvisorStore((s) => s.messages)

    if (stream.status === 'connecting' || stream.status === 'streaming') return 'thinking'
    if (stream.status === 'done' && stream.result) return 'has-response'
    if (messages.length > 0) return 'idle'
    return 'inactive'
}

const stateStyles: Record<IconState, string> = {
    idle: 'animate-pulse-slow text-violet-500',
    thinking: 'animate-spin-slow text-amber-500',
    'has-response': 'animate-bounce-gentle text-emerald-500',
    inactive: 'text-muted-foreground/50',
}

export function AdvisorIcon() {
    const iconState = useIconState()
    const mode = useAdvisorStore((s) => s.mode)
    const toggleWidget = useAdvisorStore((s) => s.toggleWidget)
    const widgetOpen = useAdvisorStore((s) => s.widgetOpen)

    // Don't show on fullscreen page
    if (mode === 'fullscreen') return null

    return (
        <TooltipProvider delayDuration={300}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <button
                        onClick={toggleWidget}
                        className={`relative flex h-8 w-8 items-center justify-center rounded-lg transition-all hover:bg-foreground/[0.06] ${
                            widgetOpen ? 'bg-foreground/[0.08]' : ''
                        }`}
                        aria-label="AI 助手"
                    >
                        <div className={`relative ${stateStyles[iconState]}`}>
                            <Sparkles className="h-4.5 w-4.5" />
                            {/* Glow ring for active states */}
                            {(iconState === 'idle' || iconState === 'thinking') && (
                                <span className={`absolute -inset-1 rounded-full opacity-20 ${
                                    iconState === 'thinking' ? 'bg-amber-400 animate-ping' : 'bg-violet-400 animate-pulse-slow'
                                }`} />
                            )}
                            {/* Notification dot */}
                            {iconState === 'has-response' && (
                                <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-background" />
                            )}
                        </div>
                    </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={8}>
                    <p>AI 助手</p>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}
