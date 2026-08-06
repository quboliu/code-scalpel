'use client'

/**
 * Cody 会话列表（历史会话 load/delete + 当前态高亮）——panel / fullscreen 侧栏共用。
 * 自包含：直接读 useCodyStore + useI18n，调用方无需传 props。
 */

import { MessageSquare, Trash2 } from 'lucide-react'
import { useCodyStore } from '@/stores/useCodyStore'
import { useI18n } from '@/lib/i18n'

export function CodyConversationList() {
    const conversations = useCodyStore((s) => s.conversations)
    const conversationId = useCodyStore((s) => s.conversationId)
    const loadConversation = useCodyStore((s) => s.loadConversation)
    const deleteConversation = useCodyStore((s) => s.deleteConversation)
    const { t } = useI18n()

    return (
        <div className="flex-1 overflow-y-auto">
            {conversations.length === 0 ? (
                <div className="px-3 py-8 text-center text-xs text-muted-foreground">{t('cody.noConversations')}</div>
            ) : (
                <ul className="p-1">
                    {conversations.map((conv) => {
                        const active = conversationId === conv.id
                        const title = conv.title || t('cody.newConversation')
                        return (
                            <li
                                key={conv.id}
                                className={`group flex items-center gap-2 rounded-md px-2 py-2 ${
                                    active ? 'bg-background text-foreground' : 'text-muted-foreground'
                                } hover:bg-background/70`}
                            >
                                <button
                                    type="button"
                                    onClick={() => loadConversation(conv.id)}
                                    className="min-w-0 flex-1 text-left"
                                >
                                    <div className="flex items-center gap-2">
                                        <MessageSquare className={`h-4 w-4 shrink-0 ${active ? 'text-foreground' : 'text-muted-foreground'}`} />
                                        <span className="min-w-0 flex-1 truncate text-sm">{title}</span>
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation()
                                        deleteConversation(conv.id)
                                    }}
                                    title={t('cody.deleteConversation')}
                                    aria-label={t('cody.deleteConversation')}
                                    className="invisible rounded p-1 text-muted-foreground transition-all group-hover:visible hover:bg-red-500/10 hover:text-red-500"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    )
}
