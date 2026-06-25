# 03 方案设计

## 文档信息

- Task ID: 202606250542-doccreation-proposal-revision-context
- 需求标题: 收拢 Proposal Revision context 装配
- 日期: 2026-06-25
- 负责人: Codex

## 1. 设计目标

- 新增包内私有 context Module，一次返回 Revision 写入需要的 Proposal context。
- 保持 patch 优先、Plan fallback。
- 避免引入新 Adapter 或外部 seam。
- 让测试覆盖 context precedence 这个 Interface 约束。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保留三个 helper，给 caller 注释 | 改动最小 | Interface 仍宽，Depth 不提升 | 否 |
| B | 新增 `proposalRevisionContext` Module，内部复用/合并三段逻辑 | caller Interface 小，Plan fallback 可集中，Locality 好 | 需要迁移测试和写入路径 | 是 |
| C | 引入 context resolver Adapter | seam 明确 | 当前只有 GORM 一个 Adapter，属于假想 seam | 否 |

## 3. 最终方案

### 3.1 方案说明

新增包内私有数据结构：

- `proposalRevisionContext`
  - `sourceProjectIDs []string`
  - `documentTemplateVersionID *uuid.UUID`
  - `diagramUsages string`

新增 resolver：

- `proposalRevisionContextForProposalWithDB(tx, userID, proposal)`
  - 解析 patch source/template/diagram。
  - 如有任一缺失且 Proposal 关联 Plan，则读取 Plan 一次。
  - 对缺失字段使用 Plan fallback。
  - 复用既有校验与引用装配逻辑。

迁移：

- `writeAppliedProposalRevisionWithDB` 调用一次 context resolver。
- 保留兼容 helper 时只作为内部 Implementation，或直接合并到 resolver。

### 3.2 选择理由

- Depth：Revision writer 不再知道 source/template/diagram 三段 fallback 规则。
- Leverage：所有 Proposal apply 与 auto apply 路径共享同一个 context Interface。
- Locality：context precedence bug 集中在 resolver。
- Seam：不新增外部 seam，避免 Adapter 过度设计。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 Proposal Revision context Module 并迁移 writer | AFK | — | 1,3 | `rg` 检查 + doccreation 测试 |
| S-2 | 补充 patch context precedence 测试 | AFK | S-1 | 2 | 新测试 |
| S-3 | 核心服务重部署与浏览器冒烟 | AFK | S-2 | 3 | API health + Puppeteer |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Proposal Revision context 私有 Module | 收拢 source/template/diagram 装配 |
| 接口 | 无外部 Interface 变化 | HTTP/API/DTO 不变 |
| 配置 | 无 | 不改配置 |
| 部署 | 重建核心服务 | 覆盖浏览器路径所需服务 |
| 文档 | 任务文档 | 记录重构、验证和闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 外部兼容。

### 6.2 数据结构变更

- 无 schema 变更。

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
| patch precedence 回归 | Revision context 错误 | 新增覆盖 patch 覆盖 Plan 的测试 | Revision fields |
| Plan not found 处理变化 | 老 Proposal apply 异常 | 保持 record not found 返回空 fallback | doccreation 测试 |
| Diagram usage JSON 变化 | 前端读取异常 | 保持既有序列化 helper | browser smoke |

## 9. 回滚方案

### 9.1 回滚条件

- Proposal apply context 测试失败。
- 浏览器冒烟出现 console error 或关键页面无法渲染。

### 9.2 回滚步骤

1. `git revert` 本任务提交。
2. 重新运行 Go 测试。
3. 重建核心服务并做浏览器冒烟。

### 9.3 回滚影响

- 回到三段 helper 分别装配 context 的旧实现。
- 不涉及数据回滚。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server && rm -f server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `rg` 检查 writer 不再分别调用三段 context helper。

### 10.3 冒烟验证

- 重建核心服务：
  - `server`
  - `frontend`
  - `hocuspocus`
  - `decompiler`
  - `plantuml-server`
  - `d2-renderer`
  - `mermaid-renderer`
- 验证：
  - API health。
  - 前端 HTTP 200。
  - Puppeteer 打开 `/`、`/workbench/doc`、`/workbench/draw`、`/doc-collections`、`/diagram-sets`、`/codesets`、`/codesets/new`。
