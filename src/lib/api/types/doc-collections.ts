// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: doc-collections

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

export interface DocumentTagCount {
    name: string;
    count: number;
    // Task 202605240500-doc-collections-pr2：来自 tag_metadata LEFT JOIN
    namespace?: 'user' | 'auto';
    color?: string; // 空表示前端 fallback tagColor() hash 配色
}
