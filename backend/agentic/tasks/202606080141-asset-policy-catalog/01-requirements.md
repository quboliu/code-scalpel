# 01 需求分析

## 文档信息

- Task ID: 202606080141-asset-policy-catalog
- 需求标题: Asset Policy / Catalog Module 第一切片
- 日期: 2026-06-08
- 负责人: Codex
- 关联需求/工单: `$improve-codebase-architecture` 候选 2；ADR 0013；`agentic/tasks/202606072246-improve-codebase-architecture/05-delivery.md`

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 的资产模型已经在 `CONTEXT.md` 与 ADR 0013 中收敛为 `{owner + visibility}`、快照发布、Bucket / 资产模块 / Market、Fork / Reference 双轨。实际代码仍按资产类型分别表达公共窗口与发布状态：DiagramSet 用 `source_kind=builtin OR published_version_no IS NOT NULL`，Document 用 `published_revision_id IS NOT NULL`，Codeset 用 `visibility=public`，Skill 与 Diagram Paradigm 用 `visibility IN (public, system)`。

### 1.2 触发原因

上一轮 `improve-codebase-architecture` 已完成候选 1：Composer Context Resolution Module。按候选优先级，下一步应处理候选 2：Asset Policy / Catalog Module。用户已要求持续推进，不再等待逐步反馈。

### 1.3 当前痛点

- Market、资产模块、Fork、Composer 候选等调用方需要知道各资产类型的公共可见谓词，Interface 偏 Shallow。
- 同一个公共窗口规则以 SQL 字符串、状态判断、注释说明的形式散在多个 Module，Locality 不足。
- 新增资产类型或调整 system/builtin 规则时，需要同步多处调用方，容易产生语义漂移。

## 2. 目标与非目标

### 2.1 目标

- 新增一个内部 Asset Policy Module，集中表达第一批资产公共窗口、owner 窗口、发布状态、fork 资格判断。
- 迁移低风险重复调用方，让 Market 和现有资产 service 复用同一组策略谓词。
- 补充聚焦单测，锁住 Document / DiagramSet / Codeset / Skill / Diagram Paradigm 的公共窗口语义。

### 2.2 非目标

- 不做数据库结构迁移。
- 不改现有 HTTP 路由、请求、响应字段。
- 不重写 Market 为物化视图或搜索索引。
- 不一次性完成 ADR 0013 Phase 3 的统一 `{owner, visibility}` 大迁移。
- 不改变 Fork / Reference 的既有产品语义。

## 3. 用户故事（User Stories）

1. 作为维护者，我希望公共资产窗口规则集中在一个 Module，以便新增资产类型或调整 public/system/builtin 语义时不用跨多个 service 猜规则。
2. 作为后续开发 2.0 的工程师，我希望 Market、资产模块、Fork 等入口共享同一套可见性判断，以便降低权限相关回归风险。
3. 作为测试维护者，我希望资产策略可以通过小型 Interface 单测覆盖，以便不用启动完整 Market 或 Studio 流程才能验证规则。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 继续 `$improve-codebase-architecture`，不等待反馈。
- 系统输入: ADR 0013、`CONTEXT.md`、上一轮架构候选清单。
- 依赖输入: 现有 `internal/models` 与各资产 service 的查询规则。

### 4.2 输出

- 页面/接口输出: 无变更。
- 数据输出: 无 schema 与数据迁移。
- 日志/指标输出: 无新增运行时日志；测试输出作为验证证据。

## 5. 影响范围

### 5.1 涉及模块

- 新内部 Module: `pkg/assetpolicy`
- 现有调用方: `pkg/api/market`、`pkg/api/diagramset`、`pkg/api/doccollection`、`pkg/api/diagramparadigm`

### 5.2 涉及接口

- 无 HTTP 接口变更。
- 仅新增 Go 内部 Interface。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无 schema 变更。
- 查询谓词应保持等价。

### 5.5 涉及部署/运维

- 无部署步骤变化。

## 6. 约束条件

- 技术约束: 必须保留现有 SQL 行为与错误语义；不得扩大公共可见窗口。
- 时间约束: 本轮只做第一切片，控制变更面。
- 兼容性约束: 前端与外部响应完全兼容。
- 安全/权限约束: 可见性和 fork 资格属于权限敏感路径，任何语义变化都必须有单测覆盖。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 公共窗口谓词迁移不等价 | 私有资产泄漏或公共资产消失 | 中 | 只迁移等价谓词，补策略单测与调用方现有测试 |
| 抽象过大导致变成新 pass-through | 增加 Interface 负担，没有 Depth | 中 | 第一切片只收真正重复的策略判断，不接管 DTO 与查询编排 |
| P 级方向被误做成大迁移 | 影响范围失控 | 低 | 明确非目标：不改 schema、不改路由、不改响应 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Asset Policy Module 存在且有单测 | 能独立验证各资产类型公共窗口与 fork 资格 | US-1, US-3 |
| AC-2 | 低风险调用方复用策略谓词 | Market / DiagramSet / Document / Diagram Paradigm 的重复谓词减少，行为等价 | US-1, US-2 |
| AC-3 | 兼容性保持 | 现有聚焦测试通过，无 HTTP 响应字段变化 | US-2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需等待用户确认，按用户要求持续推进。
- 是否存在阻塞: 无。
