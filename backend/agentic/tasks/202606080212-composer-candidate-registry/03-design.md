# 03 方案设计：Composer Candidate Registry 深化

## 候选方案

### 方案 A：只抽通用 mapper 函数

把 `Project` / `DiagramSetDetail` / `DocumentItem` 等 payload 到 `CandidateItem` 的 mapper 抽到共享文件，fetch 仍留在 surface registry。

优点：改动最小。
缺点：surface registry 仍要知道 endpoint、scope、builtin 合并、page size 等规则；Composer Candidate Registry 仍偏浅。

### 方案 B：新增 Candidate Catalog Module（采用）

新增共享 Module，提供按 kind 命名的 fetcher：

- `fetchCodesetCandidates`
- `fetchDiagramSetCandidates`
- `fetchDiagramSetWithBuiltinCandidates`
- `fetchDocumentCandidates`
- `fetchWritingParadigmCandidates`
- `fetchDiagramParadigmCandidates`
- `fetchMyMarkdownFileCandidates`
- `fetchProjectSymbolCandidates`
- `fetchProjectFileCandidates`
- `fetchReferenceLabel`

surface registry 只把这些 fetcher 接入 `ReferenceKindConfig`，并保留表面差异。

优点：候选规则 locality 明确，测试 surface 从四个 registry 收敛到一个 Module；后续新增 kind 不需要复制 endpoint normalise。
缺点：新增 Module 需要清楚命名，避免把表面过滤规则也吞进去。

### 方案 C：重做 `ComposerRegistry` 接口

把 registry 改成声明式 schema，例如 `referenceKinds: [{kind, label, icon, policy}]`，由 `Composer` 内部按 kind 调 fetcher。

优点：接口更小。
缺点：会改公共 `ComposerRegistry` contract，影响面大，也会让 `Composer` 知道太多业务 kind；不适合本轮。

## 最终方案

采用方案 B。新增前端 `Candidate Catalog` Module，作为 Composer 候选资产的 Adapter 层：

- Module 负责 endpoint 调用、payload normalise、默认 page size、Cody builtin 图集合并去重、默认引用 label lookup。
- surface registry 负责声明：
  - 允许的 `ReferenceKind`
  - 本地化 label
  - lucide icon
  - 内置命令
  - Draw engine 过滤
  - Code Agent projectId 过滤
- 不修改 `ReferenceKindConfig`、`ComposerRegistry`、API wrapper、后端 resolver。

## Module Interface

建议文件：

- `web/app/src/components/composer/candidateCatalog.ts`

接口形态：

```ts
fetchCodesetCandidates(query: CandidateQuery): Promise<CandidateList>
fetchDiagramSetCandidates(query: CandidateQuery): Promise<CandidateList>
fetchDiagramSetWithBuiltinCandidates(query: CandidateQuery): Promise<CandidateList>
fetchDocumentCandidates(query: CandidateQuery): Promise<CandidateList>
fetchWritingParadigmCandidates(query: CandidateQuery): Promise<CandidateList>
fetchDiagramParadigmCandidates(query: CandidateQuery): Promise<CandidateList>
fetchMyMarkdownFileCandidates(query: CandidateQuery): Promise<CandidateList>
fetchProjectSymbolCandidates(projectId: string, query: CandidateQuery): Promise<CandidateList>
fetchProjectFileCandidates(projectId: string, query: CandidateQuery): Promise<CandidateList>
fetchReferenceLabel(kind: ReferenceKind, id: string): Promise<string | null>
```

## 实施切片

### Slice 1：文档与共享 Module

- 建立任务文档。
- 新增 `candidateCatalog.ts`。
- 将重复 mapper 与 fetcher 搬入共享 Module。

### Slice 2：surface registry 瘦身

- Cody registry 改用共享 fetcher，并移除本地 `fetchReferenceLabel`。
- Doc / Draw / Code Agent registry 改用共享 fetcher。
- 保持 icon、label、command、skillCommandQuery 原样。

### Slice 3：测试与验证

- 新增 `composer-candidate-catalog.test.ts`。
- 保留已有 `composer-candidates.test.ts` 与 `composer-browse-modal.test.tsx`。
- 运行聚焦 Vitest 与 diff 检查。

## 兼容性

- 对外结构化引用仍是 `{kind,id,label}`。
- 候选 API 请求参数保持不变。
- Cody 的平台 builtin 图集例外保留。
- `writing_paradigm` id 继续是 template version id。
- 没有数据库、公共接口、鉴权或部署脚本变化；本任务为 A 级。

## 回滚方案

- 若候选 Module 行为有问题，可回滚本任务 commit，恢复各 surface registry 本地 fetcher。
- 因未改后端与公共接口，回滚不涉及数据迁移。

## 验证方案

- `cd web/app && npx vitest run src/__tests__/components/composer-candidates.test.ts src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidate-catalog.test.ts`
- `git diff --check`
- 视需要补充 `cd web/app && npx tsc --noEmit` 或前端更大范围测试。
