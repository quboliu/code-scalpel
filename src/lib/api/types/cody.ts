// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: cody

export interface CodyConversation {
    id: string;
    user_id: string;
    title: string;
    last_message_at: string | null;
    created_at: string;
    updated_at: string;
}

export interface CodyMessage {
    id: string;
    conversation_id: string;
    role: 'user' | 'assistant' | 'system' | 'tool';
    content: string;
    metadata: string;
    created_at: string;
}
