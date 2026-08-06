// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: code-annotations
import type { components } from '@/lib/api-types.gen';

// gen 命名为 CodeAnnotationResponse，字段与手写逐字一致（status 收窄仅为 IDE 提示，
// 本质等价于 string）。
export type CodeAnnotation = components['schemas']['CodeAnnotationResponse'];

export type CodeAnnotationListResponse = components['schemas']['CodeAnnotationListResponse'];

// gen 命名为 CreateAnnotationRequest。
export type CodeAnnotationCreateRequest = components['schemas']['CreateAnnotationRequest'];

// gen 命名为 UpdateAnnotationRequest（字段额外允许显式 null，属超集，兼容手写调用点）。
export type CodeAnnotationUpdateRequest = components['schemas']['UpdateAnnotationRequest'];
