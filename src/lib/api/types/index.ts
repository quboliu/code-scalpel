// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）。
// A2：API 契约类型的单一真源 = 后端 api/openapi.yaml（副本在 openapi/openapi.yaml）。
// 由 `npm run gen:api` 生成，CI 漂移门守同步。核心类型逐步从手写迁移为生成别名（见 ./auth）。

export * from './shared';
export * from './auth';
export * from './projects';
export * from './graph';
export * from './files';
export * from './code-annotations';
export * from './space';
export * from './doc-collections';
export * from './documents';
export * from './doc-creation';
export * from './studio';
export * from './market';
export * from './diagram-sets';
export * from './generation';
export * from './artifacts';
export * from './lexicon';
export * from './observability';
export * from './routines';
export * from './cody';
export * from './agent';
export * from './diagram-paradigms';
export * from './paradigms';
