# 01-requirements.md

## 任务背景

Workbench Doc PRD 的 Stage 4 已完成 trace/evidence 第一版，但 PRD 用户故事 US-25、US-26、US-27 仍未达到标准闭环：关键事实需要带引用，用户需要点击 citation 查看证据卡，最终 Markdown 需要保留脚注或链接引用以便可移植。

## 任务目标

- 在 Workbench Doc 生成结果中提供可移植 citation 标记。
- 在 proposal trace/evidence 中提供 citation card 所需的稳定字段。
- 在前端 evidence 面板中展示可点击/可定位的 citation card，而不是只暴露原始 JSON。
- 用专项 smoke 或现有回归验证 citation markdown、trace evidence 和 UI/API 不回退。

## 非目标

- 不接入真实联网搜索。
- 不做外部网页快照存证。
- 不实现完整通用 `agent_trace_events` 图谱。
- 不要求 LLM 真实生成引用；本阶段允许 service 在已有 evidence refs 基础上生成确定性 citation section。

## 输入输出

- 输入：doc creation proposal 已有的 `evidence_refs`、source projects、template/version、diagram usage、agent session 信息。
- 输出：包含脚注/链接引用的 Markdown，trace endpoint 返回 citation-friendly evidence cards，Workbench Doc UI 可展示证据卡。

## 影响范围

- 后端：`pkg/api/doccreation` proposal generation、trace DTO/service、测试与 smoke。
- 前端：Workbench Doc trace/evidence 面板与 API 类型。
- 文档：Stage 9 任务档案与 PRD 闭环矩阵。

## 风险与约束

- Citation 不能伪造外部事实；只能引用系统已知 provenance，例如项目、模板、diagram、proposal/session。
- Markdown 引用必须稳定、可移植，不依赖前端私有状态。
- 旧 proposal 没有 citation section 时，trace UI 仍需兼容。

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | Markdown citation | 生成 proposal/revision markdown 中保留脚注或链接引用。 |
| AC-2 | Evidence card | trace endpoint 返回可渲染证据卡字段，前端展示 citation/evidence card。 |
| AC-3 | 可点击定位 | 前端可从 citation/evidence 列表定位/展开证据详情。 |
| AC-4 | 回归不破坏 | doccreation 单测、前端类型检查、核心 Workbench Doc smoke 通过。 |
