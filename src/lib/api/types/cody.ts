// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: cody
import type { components } from '@/lib/api-types.gen';

// gen 命名为 Conversation（多 surface 统一会话根，Cody 用 surface="cody"）；
// 比手写多 surface / entity_id / leaf_id 字段，均为只读消费场景下的超集，兼容手写调用点。
export type CodyConversation = components['schemas']['Conversation'];

// spec 与手写逐字一致，迁移为生成别名。
export type CodyMessage = components['schemas']['CodyMessage'];
