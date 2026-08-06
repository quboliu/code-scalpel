// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: files
import type { components } from '@/lib/api-types.gen';

// spec 与手写逐字一致，迁移为生成别名。
export type FileNode = components['schemas']['FileNode'];

export type FileTreeResponse = components['schemas']['FileTreeResponse'];

export type FileContentResponse = components['schemas']['FileContentResponse'];
