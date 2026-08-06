# 03 方案设计

## 文档信息

- Task ID: 202606200026-ua-cards-native-codegraph-source
- 需求标题: UA Cards Native CodeGraph source
- 日期: 2026-06-20
- 负责人: Codex

## 1. 设计目标

- Structural、Domain、Knowledge 三类 Cards source 形成一致架构：native optional source 优先，旧派生路径 fallback。
- Native CodeGraph 是 Neo4j code facts 的只读读模型，不创建第二份真实数据源。
- 前端 adapter 输出现有 `CardsGraphModel`，避免 search/export/path/tour 各自分叉。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只在前端把 `/graph/knowledge` 再解释成结构图 | 不改后端 | 语义错误，KnowledgeGraph 不等于 CodeGraph | 否 |
| B | 新增 `/graph/code`，后端从 Neo4j facts 派生 UA CodeGraph，前端 adapter 转 `CardsGraphModel` | 合同清晰，和 Domain/Knowledge 对齐，fallback 清楚 | 需要前后端纵切和测试 | 是 |
| C | 新增持久化 UA native graph 表 | 后续可缓存更强 | 超出最小纵切，带数据库/迁移风险 | 否 |

## 3. 最终方案

### 3.1 方案说明

新增 `GET /api/v1/projects/:id/graph/code`，返回 UA-shaped CodeGraph:

- `kind`: `code`
- `nodes`: code nodes，使用 UA code node type，同时通过 `codeMeta.role` 明确 `package/file/symbol`
- `edges`: code relationships，映射为 UA code edge type
- `layers`: 包分组层
- `tour`: 后端给出轻量导览，前端结构 tour 仍可按 model 派生

前端新增 `cardsUaCodeApi` 与 `cardsUaCodeAdapter`:

- API 行为模仿 Knowledge/Domain optional source。
- loaded 时返回 `CardsGraphModel`。
- missing/invalid/request_error 时返回 diagnostics，不 throw 到页面。
- `CardsGraphPage` 优先使用 native code model；未 loaded 时才拉 `fetchMapGeoJSON` 并调用原有 `buildUaCardsModel`。

### 3.2 选择理由

- 不改变 Neo4j 作为唯一事实源。
- 不让 Map GeoJSON 继续成为 Cards structural 的事实合同。
- 下游仍拿同一个 `CardsGraphModel`，最大限度兼容已有功能。
- 不需要数据库迁移，风险低。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 后端 Native CodeGraph endpoint | AFK | — | 1,3 | Go focused tests |
| S-2 | 前端 CodeGraph adapter 与 source API | AFK | S-1 contract | 1,2,4 | Vitest adapter/API tests |
| S-3 | CardsGraphPage native-first fallback | AFK | S-2 | 1,4 | Vitest fallback test |
| S-4 | 文档、验证、提交 | AFK | S-1~S-3 | 全部 | `go test` / `npm test` focused |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 后端 CodeGraph read model | 从 Neo4j facts 派生 UA CodeGraph |
| 接口 | `GET /projects/:id/graph/code` | 和 `/graph/domain` `/graph/knowledge` 同级 |
| 前端 | CodeGraph source API/adapter | native-first, GeoJSON fallback |
| 测试 | Go + Vitest focused tests | 覆盖合同、adapter、fallback |
| 配置/部署 | 无 | 不运行 Docker Compose，不部署 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `GET /api/v1/projects/:id/graph/code`
- 请求: Bearer token，与现有 graph routes 一致。
- 响应: UA CodeGraph JSON。
- 兼容性: 204 表示 producer 不可用；404/403/500 语义与现有 routes 一致。前端也会尝试 `/graph/cards/code` 作为未来兼容路径。

### 6.2 数据结构变更

- 前端 `CardsUaCodeMeta`:
  - `role`: `package | file | symbol`
  - `packageId`
  - `fileId`
  - `loc`
  - `degree`
  - `originalType`
  - `qualifiedName`
  - `sourceId`
- 后端 `CardsUaCodeNode` / `CardsUaCodeEdge` / `CardsUaCodeGraphResponse` 与 TypeScript contract 对齐。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: GeoJSON fallback 保留。
- 前端兼容: `CardsGraphModel` 输出不变。
- 数据兼容: 不迁移数据。
- 部署兼容: 新 route 是新增只读 endpoint；旧 route 不变。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| Native adapter 无法恢复文件归属 | 结构图缺节点或关系 | `codeMeta` + hierarchy edge + filePath 多级推导 | WarningBanner diagnostics |
| Endpoint 性能不稳定 | 首开慢 | 复用 `GetProjectKnowledgeFacts` 限流和 service cache | 后续 live latency |
| Native schema invalid | 页面异常 | invalid 只产生 diagnostics，并 fallback GeoJSON | focused tests |

## 9. 回滚方案

### 9.1 回滚条件

- `/graph/code` 导致后端错误或明显性能退化。
- Cards structural native source 出现白屏或严重模型错误。

### 9.2 回滚步骤

1. 回滚本分支提交。
2. 或在前端移除 `fetchOptionalCardsUaCodeGraph` 调用，恢复直接 GeoJSON。
3. 后端 route 保留也无副作用；如需完全撤销，删除 `/graph/code` route 与 builder。

### 9.3 回滚影响

- 回滚后 Cards structural 继续使用 GeoJSON 派生模型。
- Knowledge/Domain 不受影响。

## 10. 验证方案

### 10.1 构建验证

- 不跑 Docker Compose。
- 可按风险运行前端 focused tests 和 Go package tests。

### 10.2 测试验证

- `go test ./pkg/api/graph -run 'CardsUaCode|GetCardsUaCode'`
- `npm test -- ua-cards-code-native-adapter.test.ts ua-cards-code-source-api.test.ts ua-cards-code-source-fallback.test.tsx`

### 10.3 冒烟验证

- 本任务不部署；如需要 live 冒烟由后续合并/部署任务执行。

### 10.4 监控观察点

- `/graph/code` 响应大小与延迟。
- Cards warning banner 是否出现 `code-source` diagnostics。

## 11. 设计结论

- 是否可实施: 可实施。
- 实施边界: 只做 native source 最小纵切；不做移动端，不部署。
- 需补充事项: 后续可把 code source badge 做成和 Knowledge source badge 同等级 UI，但不属于本切片必要条件。
