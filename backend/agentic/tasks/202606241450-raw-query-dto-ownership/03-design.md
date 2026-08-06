# 03 方案设计

## 文档信息

- Task ID: 202606241450-raw-query-dto-ownership
- 需求标题: 收口 Raw readmodel DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计目标

- 让 Raw Cypher readmodel seam 拥有自己的 query DTO。
- 保持底层 Neo4j 执行、HTTP JSON 和 QA panels 行为不变。
- 用小切片继续降低 API/agent 对 Neo4j DTO 的知识依赖。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 `query` 包定义 `CypherQueryResult`，Neo4j adapter 做字段映射 | seam ownership 清晰；fake 可脱离 Neo4j DTO；兼容现有行列结构 | 需要同步 QA panels 类型断言 | 是 |
| B | 继续复用 Neo4j DTO，只更新注释说明这是 deliberate exception | 代码改动最小 | seam 仍浅，后续 adapter 替换继续泄漏存储知识 | 否 |
| C | 直接把底层 Neo4j client 改成返回 query DTO | 看似减少 mapping | 会让 storage layer 反向依赖 query seam，方向错误 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 `pkg/graph/query/raw.go` 定义 `CypherQueryResult`。
- `RawReader.RawCypher` 返回 `*query.CypherQueryResult`。
- `neo4jstore.RawAdapter` 调用 `neo4j.Client.ExecuteCypherQuery` 后映射为 query DTO。
- `RawFake` 返回 query DTO 类型签名，但行为仍是 `ErrRawUnsupported`。
- API service 和 QA panels 只依赖 query Raw DTO。

### 3.2 选择理由

- 这是最小且方向正确的 ownership 收口：Neo4j 知识集中在 adapter，调用方只知道 readmodel seam 的 interface。
- 保留 Raw Cypher escape hatch 的必要复杂度，不扩大重构范围。
- adapter mapping 可单测，QA panels 回填可沿用既有行为测试。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | query Raw DTO 与 adapter mapping | AFK | — | US-1, US-3 | `go test ./pkg/graph/query/...` |
| S-2 | API service 与 QA panels 迁移 typed result | AFK | S-1 | US-1, US-2 | `go test ./pkg/api/graph` |
| S-3 | 全局回归与静态检查 | AFK | S-1, S-2 | 全部 | `go test ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server`、`git diff --check` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | `RawReader` 返回 query DTO | `pkg/graph/query` 不再导入 Neo4j DTO |
| 代码（adapter） | Neo4j Raw adapter 增加 DTO mapping | storage DTO 不再穿透 seam |
| 代码（测试） | QA panel Cypher 测试迁移到 query DTO | 防止 typed result 回填退化 |
| 接口 | HTTP JSON 不变 | 仅 Go 内部 interface 变化 |
| 配置 | 无 | 无配置变化 |
| 部署 | 无 | 无部署脚本变化 |
| 文档 | 任务闭环文档 | 记录本切片背景、设计与验证 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无 HTTP 路径变化。
- 请求: 无变化。
- 响应: 无 JSON 变化。
- 兼容性: Go 内部 `query.RawReader` 返回类型由 Neo4j DTO 改为 query DTO。

### 6.2 数据结构变更

- 新增 query-owned `CypherQueryResult`，字段保持 `Columns []string`、`Rows [][]any`、`TotalRows int`。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: HTTP 与 SSE 数据字段保持兼容。
- 前端兼容: 前端接收的 `columns` / `rows` / `total_rows` 不变。
- 数据兼容: 无数据迁移。
- 部署兼容: 无部署变化。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| typed result 类型迁移后 QA panels 不识别 | cypher panel 或 graph panel 缺失 | 更新类型断言和测试 | unified QA panel 测试 |
| adapter mapping 浅拷贝导致调用方改动底层 slice | 理论上可能影响同进程引用 | 当前底层 result 新建后立即返回；保持字段结构，不引入深拷贝复杂度 | adapter mapping 单测 |
| search 未覆盖所有 Neo4j Raw DTO 引用 | 残留 seam 泄漏 | `rg` 静态检查 | `rg "CypherQueryResult|RawCypher"` |

## 9. 回滚方案

### 9.1 回滚条件

- `execute_cypher` 结果无法回填 cypher table 或 graph panel。
- API graph / agent 相关测试出现无法接受的行为变更。

### 9.2 回滚步骤

1. revert 本任务 commit。
2. 重新运行 API graph 和 agent 相关测试。
3. 若线上已部署，回退到上一镜像或上一 commit。

### 9.3 回滚影响

- 回滚只影响内部 Go DTO ownership，不涉及数据或配置。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server`

### 10.2 测试验证

- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel ./pkg/agent/tools`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`

### 10.3 冒烟验证

- 本轮不启动服务；通过 API/agent 单测覆盖内部 contract。

### 10.4 监控观察点

- 无新增运行时监控。若后续手动冒烟，观察 Cypher query response、QA done event 的 `columns` / `rows` / `total_rows`。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 Raw Cypher DTO ownership 与直接消费者。
- 需补充事项: 后续继续处理 GraphBrowse / Knowledge / Insight 等剩余泄漏点。
