# 03 方案设计

## 文档信息

- Task ID: 202606080141-asset-policy-catalog
- 需求标题: Asset Policy / Catalog Module 第一切片
- 日期: 2026-06-08
- 负责人: Codex

## 1. 设计目标

- 建立一个小而深的 Asset Policy Module，承载资产 public / owner / fork 资格等共享语义。
- 第一切片只迁移重复谓词和状态判断，避免 schema/API/UI 变化。
- 让 Interface 成为测试面，先为后续 Asset Catalog 打地基。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 维持各 service 内联谓词 | 无变更风险 | Locality 继续不足，后续资产类型继续漂移 | 否 |
| B | 一次性建立完整 Asset Catalog 读模型 | 长期最统一 | 涉及 schema / 索引 / API 行为，超出本轮 | 否 |
| C | 先抽 Asset Policy Module，保留各 service 查询编排 | 风险低，可测试，能减少重复 | 不能立即解决 Market 大列表性能 | 是 |

## 3. 最终方案

### 3.1 方案说明

新增 `pkg/assetpolicy` Module，提供：

- 各资产类型的 public SQL 谓词构造。
- owner-visible SQL 谓词构造。
- 行级状态判断：是否 public、是否可 fork、是否可编辑。
- 小型枚举或常量承载资产类型名称，避免调用方散落字符串心智。

现有 Market / DiagramSet / Document / Diagram Paradigm 保留 Adapter 角色：它们仍决定如何查询、排序、投影和返回 DTO，但不再各自发明 public/fork 谓词。

### 3.2 选择理由

- 这个 Module 有 Depth：调用方用一个短 Interface 得到跨资产 public / owner / fork 语义。
- Locality 会集中在资产策略，后续 ADR 0013 Phase 3 有清晰落点。
- 兼容性风险可控，因为第一切片不改数据库、路由和响应。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Asset Policy 谓词与状态判断 | AFK | — | US-1, US-3 | `go test ./pkg/assetpolicy` |
| S-2 | Market 与资产 service 低风险迁移 | AFK | S-1 | US-1, US-2 | `go test ./pkg/api/market ./pkg/api/diagramset ./pkg/api/doccollection ./pkg/api/diagramparadigm` |
| S-3 | 文档闭环与架构候选记录 | AFK | S-2 | US-2 | `git diff --check` 与交付文档复读 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 新增 `pkg/assetpolicy` | 集中资产策略谓词和状态判断 |
| 代码（调用方） | 迁移 Market / DiagramSet / Document / Diagram Paradigm 的重复 public/fork 判断 | 保持行为等价 |
| 接口 | 无 HTTP 变更 | 对外兼容 |
| 配置 | 无 | — |
| 部署 | 无 | — |
| 文档 | 补齐任务文档 | 符合仓库纪律 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无 HTTP 路径变更。
- 请求: 无变更。
- 响应: 无变更。
- 兼容性: 完全兼容。

### 6.2 数据结构变更

- 无数据库 schema 变更。
- 仅新增 Go 内部类型和函数。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是。
- 前端兼容: 是。
- 数据兼容: 是。
- 部署兼容: 是。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| public 谓词迁移不等价 | 私有资产泄漏或公共资产缺失 | 先写策略单测，再迁移调用方并跑现有测试 | Market public 列表、Fork 404 行为 |
| 可编辑 / 可 fork 判断混淆 | owner 误判或 builtin 被误改 | 保留现有 mutation guard，仅迁移只读策略和 fork 源判断 | DiagramSet / Diagram Paradigm fork 测试 |
| Module 过浅 | 新增一层但没有 Leverage | 只收重复资产策略，不接管 DTO 与排序 | 调用方重复谓词减少 |

## 9. 回滚方案

### 9.1 回滚条件

- 聚焦测试出现权限语义失败。
- 代码审查发现 public/private 行为有非预期变化。

### 9.2 回滚步骤

1. 回退本任务 commit。
2. 恢复各 service 内联谓词。
3. 重新执行聚焦测试。

### 9.3 回滚影响

- 因无 schema / API 变更，回滚只影响代码实现，不需要数据修复。

## 10. 验证方案

### 10.1 构建验证

- 本轮以 Go 聚焦测试为主。

### 10.2 测试验证

- `go test ./pkg/assetpolicy`
- `go test ./pkg/api/market ./pkg/api/diagramset ./pkg/api/doccollection ./pkg/api/diagramparadigm`

### 10.3 冒烟验证

- 本切片不改前端和 live 路由，暂不做前端症状级验证。

### 10.4 监控观察点

- Market public 资产数量是否异常下降或上升。
- Fork private 资产是否仍返回 not found。
- builtin/system 资产是否仍按既有规则可见。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅第一切片 Asset Policy，不进入完整 Asset Catalog。
- 需补充事项: 后续可在第二轮考虑 Catalog row projection 与跨类型分页性能。
