# 02-current-state.md

## 当前状态

- `CreatePlan` 已保存 goal、source、template、plan_json，但不会在无显式模板时给出推荐理由。
- `GeneratePlan` 的 proposal `patch_json` 已记录 `generated_by`、template、diagram、agent session 等 metadata，但没有 namespace chain。
- Space 发布 API 已能向指定 project/path 发布 revision；现有 smoke 覆盖单 project、409 conflict 和 overwrite，但没有显式验证同一 revision 发布到第二个 project。
- PRD 矩阵顶部表格仍保留 Stage 1-7 的旧状态，需要按 Stage 1-10 结果回填。

## 缺口

- US-10：用户看不到为什么推荐某个模板。
- US-31：同一文档发布到多个项目 Space 缺少专项验证证据。
- US-39：跨 namespace 调用在 trace 中不可见。

## 约束

- 不依赖真实 LLM 或外部搜索。
- 不引入完整 agent trace events 表。
- 不改变用户显式选择模板的语义；推荐只作为 plan_json metadata。
