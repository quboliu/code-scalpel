# 02 现状分析

## 当前实现位置

- `pkg/api/doccreation/references.go`：当前用 `mergeReferencesIntoPlanReq` 直接按 kind 把 raw id 折叠进 Plan 字段，不查库。
- `pkg/api/doccreation/service.go`：`CreatePlan` 先调用 `mergeReferencesIntoPlanReq`，再解析 goal、command prompt 和 Plan 字段校验。
- `pkg/api/doccreation/references_test.go`：测试 raw id 折叠、未知 kind 丢弃和 command prompt 文本拼接。
- `pkg/composerctx`：已拥有 PlanEffects、command prompt 和 version id / template id 兼容逻辑。

## 关键路径

1. 前端 Doc Composer 提交 `references` 与可选 `command`。
2. `CreatePlan` 当前直接把 raw refs 合并进 `req`。
3. `CreatePlan` 后续校验 source projects、template version 与 diagram set ids。
4. command skill prompt 当前由 Doc 本地 `loadCommandSkillPrompt` 查询，再通过 `buildGoalWithCommandPrompt` 合并进 goal。

## 已知问题

1. Doc 本地归并不理解共享 Module 的 version id / template id 兼容、system/builtin 例外和 command skill 可见性。
2. `mergeReferencesIntoPlanReq` 是浅 Implementation：Interface 几乎等于 Implementation，且核心语义已迁到 `pkg/composerctx`。
3. Doc 表面只支持三种 kind；共享 Module 支持更多 kind，因此 Adapter 需要先过滤 doc 不支持的引用。

## 影响上下游

- 本切片只影响 Doc Workbench `CreatePlan` 的结构化 `@` 与 `/` command 处理。
- Plan 写入模型、后续 proposal 生成和前端请求形态不变。
- 显式 Plan 字段仍由原校验链处理。
