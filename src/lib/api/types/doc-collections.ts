// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: doc-collections
import type { components } from '@/lib/api-types.gen';

// TODO: migrate to gen type when spec aligns —— gen 的 DocCollectionResponse 缺失
// visibility 字段（spec 尚未补齐该属性），手写版本先保留。
export interface DocumentCollection {
    id: string;
    owner_id: string;
    name: string;
    slug: string;
    icon?: string;
    description?: string;
    visibility: 'private' | 'public';
    sort_order: number;
    created_at: string;
    updated_at: string;
}

// gen 命名为 DocCollectionTagCount，字段与手写逐字一致。
export type DocumentTagCount = components['schemas']['DocCollectionTagCount'];
