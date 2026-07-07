// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: lexicon
import type { components } from '@/lib/api-types.gen';

// gen 命名为 LexiconEvidenceResponse，字段与手写逐字一致。
export type LexiconEvidence = components['schemas']['LexiconEvidenceResponse'];

// gen 命名为 LexiconTermResponse，字段与手写逐字一致（entry_kind/scope/category 收窄仅为
// IDE 提示，本质等价于 string，调用点均为等值比较，兼容宽 string）。
export type LexiconTerm = components['schemas']['LexiconTermResponse'];

// gen 命名为 LexiconExportFileResponse，字段与手写逐字一致。
export type LexiconExportFile = components['schemas']['LexiconExportFileResponse'];

// spec 与手写逐字一致，迁移为生成别名。
export type LexiconListResponse = components['schemas']['LexiconListResponse'];
