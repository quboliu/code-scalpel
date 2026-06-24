# 01-requirements.md

## 任务背景

Stage 1-10 已完成 Workbench Doc PRD 大部分能力，但 canonical PRD 矩阵仍有若干未闭环或未回填项。经复核，仍需标准收敛三个不依赖外部 LLM 的缺口：模板推荐理由、多目标 Space 发布专项验收、跨 namespace trace 可见性。

## 任务目标

- 为创作计划补充模板推荐理由，让用户知道系统为什么建议某个模板。
- 为 proposal trace 补充 namespace 调用链，至少展示 doc，以及引用图表时展示 draw。
- 明确验证同一 Workbench Doc revision 可发布到多个项目 Space。
- 回填 PRD 闭环矩阵中过时的 Stage 1-10 状态。

## 非目标

- 不实现自动发现项目。
- 不接入真实联网搜索。
- 不实现完整 `agent_trace_events` 图谱。
- 不强制真实 LLM 必须在线；本阶段保持 deterministic fallback 可验证。

## 影响范围

- 后端：`pkg/api/doccreation` 计划创建/更新、proposal patch metadata。
- 前端：Workbench Doc 当前计划与 trace 面板展示推荐理由和 namespace chain。
- Smoke：扩展 publish smoke 或新增专项，验证多项目发布。
- 文档：Stage 11 任务档案与 canonical PRD 矩阵。

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 模板推荐理由 | 无显式模板时，plan_json 包含可展示的 template recommendation；前端展示理由。 |
| AC-2 | 跨 namespace trace | proposal patch/trace UI 展示 namespace chain，diagram refs 场景包含 `draw`。 |
| AC-3 | 多 Space 发布 | 同一 revision 可发布到两个不同 project Space，并保留 metadata。 |
| AC-4 | 矩阵校准 | canonical PRD 矩阵中过时状态回填，剩余边界明确。 |
