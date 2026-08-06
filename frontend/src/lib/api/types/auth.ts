// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: auth
import type { components } from '@/lib/api-types.gen';

// Types
// A2：User / AuthResponse 已迁移为 OpenAPI 生成类型别名（spec 与手写逐字一致）。
export type User = components['schemas']['User'];

export type AuthSession = {
    id: string;
    current: boolean;
    user_agent: string;
    ip_address: string;
    created_at: string;
    last_seen_at: string;
    expires_at: string;
    revoked_at?: string;
};

export type AuthResponse = components['schemas']['AuthResponse'] & {
    session_token?: string;
    session?: AuthSession;
};
