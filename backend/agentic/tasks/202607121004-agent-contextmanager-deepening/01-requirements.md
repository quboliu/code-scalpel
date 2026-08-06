# 01 需求分析

## 文档信息

- Task ID：`202607121004-agent-contextmanager-deepening`
- 需求标题：深化 Agent contextmanager Module
- 日期：2026-07-12
- 分级：A（Agent runtime 共享不变量重构；已实施并验证）

## 需求背景

架构走查发现 Agent 历史回放与 live round compaction 分别由多个上下文 Module 管理。accepted ADR 0016 规定 `tool_use` 与 `tool_result` 必须保持完整配对，但当前 `SnipStrategy` 会删除 error/empty `tool_result` 并保留对应 `tool_use`，测试还把 orphan 行为固化为预期。

用户选择优先深化 Agent contextmanager，并要求先按大改动流程完成现状、设计与决策，再实施。

## 目标

- 以运行证据重建历史回放、live round、budget、windowing、summary 与 prompt-too-long recovery 的完整调用链。
- 明确 canonical contextmanager Module 应拥有的 Interface、不变量与错误模式。
- 比较迁移策略、Adapter 保留范围及兼容期，执行 deletion test。
- 建立无 orphan、预算上限、摘要替换及真实 loop replay 的契约测试方案。

## 非目标

- 不修改 Agent 以外的业务 Module。
- 不以截断、忽略错误、超时或降低配对规则作为 workaround。
- 不尝试从旧 preview row 伪造不存在的 raw result。
- 不在没有独立 leaf CAS 语义前把子 Agent sidechain 接入主 Conversation 可见 leaf。

## 用户故事

1. 作为 Agent runtime 维护者，我希望一个 Module 拥有所有上下文不变量，以便修复一次即可覆盖历史回放与 live round。
2. 作为调用者，我希望通过较小 Interface 获得预算、压缩和配对安全，以便不再理解多个阈值与 strategy ordering。
3. 作为测试维护者，我希望 Interface 就是测试面，以便所有 Adapter 自动接受同一契约矩阵验证。

## 约束与风险

- 必须服从 accepted ADR 0016 的完整轨迹和 `tool_use`/`tool_result` 配对要求。
- 需要保持现有 Agent 行为对等，不能把“减少上下文”变成信息静默丢失。
- compaction 在 token 压力路径运行，必须防止递归摘要、死循环与 budget 震荡。
- 自动压缩必须是达到 soft limit 后的正常路径；typed budget error 只能是压缩失败、无进展或仍超 hard limit 的最终护栏。
- 任何切换必须 fail-closed；依赖不可达时测试失败，不得 `t.Skip`。

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 现状证据 | 调用链、状态所有权、阈值、错误模式和现有测试均有文件/运行证据 |
| AC-2 | Interface 设计 | 用户确认 Module 责任、Adapter 形状、迁移策略及删除范围 |
| AC-3 | 契约测试 | 定义无 orphan、budget、summary、recovery 与 replay 测试矩阵 |
| AC-4 | 零抢跑 | 设计确认前无 Go 产品代码变更 |
| AC-5 | 完整 Prompt 预算 | 每次 provider call 前计入 system、tools、history/query、image、结构开销与 output reserve |
| AC-6 | 自动压缩 | soft limit 触发 whole-turn summary；仅严格缩小且低于 hard limit 才继续 |
| AC-7 | 原子历史 | raw append 与 boundary replacement 均以 expected leaf CAS 推进，冲突 reload 且 fail-closed |
| AC-8 | 真实轨迹 | tool result 落库前不做 preview；仅显式 refetchable 成功 result 可在 Prompt 投影减量 |
| AC-9 | 生产验收 | race/gate 通过，容器健康，真实 authenticated tool round 及同 conversation replay 通过 |

## 当前决策状态

- 已确定：深化 Agent contextmanager。
- 已确定：选择方案 A，由 per-run `ContextSession` 拥有完整 trajectory lifecycle。
- 已确定：不完整尾 turn 隔离后从最后完整 turn 继续；中段损坏 fail-closed；不伪造 result、不重放 tool。
- 已确定：raw trajectory 永远保存完整值；只有 registry 明确 `refetchable` 的成功 result 可在 Prompt projection 中按年龄减量。
- 已确定：原 Q4 “投影后直接报错”的问题建模不完整，必须先纳入 pre-turn 与 mid-turn 自动压缩。
- 已确定：自动压缩优先；provider 估算误差时同 run 只恢复一次；无进展、失败或仍超 hard limit 才返回 typed budget error。
- 已确定：旧 preview 无法逆向恢复，作为不可变历史限制保留并标诊断；从 cutover 起保证 raw result 全量保存，不伪造迁移。
- 实施授权：用户于 2026-07-12 明确同意推荐方案并要求开始。
- 实施状态：上述验收项已全部落地并取得运行产物，见 `04-verification.md`。
