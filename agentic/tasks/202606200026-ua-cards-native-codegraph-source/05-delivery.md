# 05 交付总结

## 文档信息

- Task ID: 202606200026-ua-cards-native-codegraph-source
- 日期: 2026-06-20
- 级别: P（公共接口新增 + 部署相关边界），按 P 级要求附风险/回滚/监控

## 1. 变更说明

让 Cards structural 视图直接消费从 Neo4j 派生的 UA-shaped CodeGraph，Map GeoJSON 降为 fallback。Neo4j 仍是唯一事实源，不加表、不持久化 read model。

### S1 后端

- 新增只读 endpoint `GET /api/v1/projects/:id/graph/code`，与 `/graph/domain`、`/graph/knowledge` 同级、同 auth middleware、同错误约定（producer 不可用 204；403/404/500 一致）。
- 复用现有 graph service、`loadAccessibleProject`、`latestGraphAnalysisVersion`、`getCardsUaKnowledgeBaseGraph`（即 `GetProjectKnowledgeFacts` 限流 + base graph cache），未新增数据源。
- 新增文件：`code_graph_types.go`、`code_graph_builder.go`、`code_graph.go`、`code_graph_test.go`；`handler.go` 注册路由。
- `BuildCardsUaCodeGraph` 镜像 domain builder 的层级派生（containment 边 + 节点属性还原 package/file/symbol 归属），把 role/packageId/fileId/originalType/degree/loc/qualifiedName/sourceId 写进 `codeMeta`；containment 不进 edges（层级已在 codeMeta），仅语义关系成边；未知关系类型映射为合法的 `related`，避免越界类型让前端整体判 invalid。

### S2 前端

- 新增 `cardsUaCodeApi.ts`（`fetchOptionalCardsUaCodeGraph` + `cardsUaCodeSourceDiagnosticsToIssues`）与 `cardsUaCodeAdapter.ts`（`adaptCardsUaCodeGraph`），镜像 Knowledge/Domain optional native source 行为：loaded 返回 `CardsGraphModel`；missing/invalid/request_error 返回 diagnostics，绝不 throw 到页面。
- `cardsUaGraphTypes.ts` 加 `CardsUaCodeMeta` 类型与节点 `codeMeta?` 字段；`cardsUaGraphGuards.ts` 加 `parseCardsUaCodeGraph`（复用既有 `isCardsUaCodeGraph`）。

### S3 前端

- `CardsGraphPage` 改 native-first：先并行试 native code/knowledge/domain 三 source，code native 可用（loaded 且模型有内容）即用其 `CardsGraphModel`；否则才拉 `fetchMapGeoJSON` + `buildUaCardsModel`（既有 GeoJSON 路径完整保留）。code source 诊断并入 `model.issues`，由现有 WarningBanner 呈现。接进切片 I 的现有 loading/empty/error shell，未改 `CardsGraphView`/`CardsShellMessage` 接口。

### S4

- 补全 `04-verification.md`、`commands.md`（新加坡中文）。

## 2. 确切的 UA CodeGraph 响应合同（供前后端对齐）

```jsonc
{
  "version": "1.0.0",
  "kind": "code",
  "project": { "name", "languages": [], "frameworks": [], "description", "analyzedAt", "gitCommitHash" },
  "nodes": [{
    "id", "type": "module|file|function|class",   // UA 展示词汇
    "name", "filePath?", "lineRange?": [start,end],
    "summary", "tags": [], "complexity": "simple|moderate|complex", "languageNotes?",
    "codeMeta": {
      "role": "package|file|symbol",   // 结构权威角色（前端 adapter 据此归类）
      "originalType": "Package|File|Method|Function|Class|...",  // Neo4j 原类型；前端作 symbolKind 上色
      "degree": 3, "sourceId": "<node id>",
      "packageId?": "<package node id>", "fileId?": "<file node id>",
      "loc?": 58, "qualifiedName?", "communityId?"
    }
  }],
  "edges": [{ "source", "target", "type": "calls|imports|implements|inherits|depends_on|...|related", "direction": "forward", "description?", "weight": 0..1 }],
  "layers": [{ "id": "layer:<pkg>", "name", "description", "nodeIds": [] }],
  "tour":   [{ "order": 1, "title", "description", "nodeIds": [], "languageLesson?" }]
}
```

注：`layers`/`tour` 为合同完整性字段；结构渲染由前端 `buildUaCardsModel` 从 packages/files/symbols/relations 自行重导，不消费这两字段（保证与 GeoJSON 路径对等）。

## 3. native-first 如何接进切片 I 而不破坏其状态

- `CardsGraphPage` 仅改 `useEffect` 取数编排与渲染门禁（`!data || !model` → `!model`，删掉仅作门禁的 `data` state），状态机 `loading/ready/empty/error` 与切片 I 的 `CardsShellMessage`（`ua-cards-status-shell`/`ua-cards-status-main` data-state）原样保留。
- native code 不可用 → 回落 GeoJSON；GeoJSON 空 features 或 `MapNotReadyError` → 仍走切片 I 的 `empty` shell。fallback 测试显式断言该 empty 状态。
- 关键：adapter **不**另写一套结构模型 builder（会与 GeoJSON 路径分叉、丢功能），而是把校验后的 CodeGraph 投射成「只含 properties 的 synthetic MapGeoJSON」再喂给唯一的 canonical `buildUaCardsModel`。`buildUaCardsModel` 只读 `feature.properties`、从不读 geometry（已核对 + `ua-cards-model.test` 佐证），故 native 与 GeoJSON 两路产出同型 `CardsGraphModel`，search/export/path/tour 零分叉——对等 by construction，非七拼八凑。

## 4. 测试与构建结果

- 后端：`go build ./...` 通过；`go test ./pkg/api/graph -run 'CardsUaCode|GetCardsUaCode'` 3/3 PASS；domain/knowledge 无回归。
- 前端：3 个新测试文件 14/14 PASS；共享文件 + 切片 I 回归 8 文件 33/33 PASS；`npm run build` `✓ Compiled successfully`（仅既有 warning）。

## 5. P 级附加要求

### 5.1 风险评估

- Neo4j 缺完整 package/file hierarchy → 部分 symbol 缺归属：后端多级派生（containment 边 + 属性 + 经文件回推 package），前端对无 fileId symbol 丢弃 + `unanchored_symbol` 诊断，不影响其余渲染。
- native schema 异常 → 仅产 diagnostics 并回落 GeoJSON，绝不白屏（invalid 测试覆盖）。
- endpoint 读取过大影响首开：复用 `GetProjectKnowledgeFacts` 限流（`cardsUaKnowledgeMaxNodes=2000`）与 base graph cache，前端仍有 symbol render limit。

### 5.2 回滚方案

- 回滚本分支提交即可；或仅在前端移除 `fetchOptionalCardsUaCodeGraph` 调用恢复直连 GeoJSON。
- 后端 `/graph/code` 为纯新增只读 route，保留无副作用；如需彻底撤销，删 route + builder/types/handler。

### 5.3 灰度/分批发布建议

- 后端 endpoint 先上（只读、新增、零迁移、不影响旧 route），观察响应大小/延迟稳定后再让前端 native-first 生效；前端天然带 fallback，可按项目灰度（个别项目 native 异常会自动回落，不需后端开关）。

### 5.4 监控观察点

- `/graph/code` 响应体大小与 P95 延迟（对比 `/graph/map/geojson`）。
- Cards WarningBanner 是否出现 `code-source` 诊断（native 失败回落信号）。
- Cards 首开是否仍能在 native loaded 时跳过 GeoJSON 请求（减少一次大请求）。

## 6. 闭环结论

- 已完成项：S1（后端 endpoint + builder + tests）、S2（前端 adapter + source API + tests）、S3（CardsGraphPage native-first + fallback test）、S4（文档）。
- 未完成项：仅 live 冒烟（按 P 级约束本任务不部署、不起 stack），留待合并/部署任务。
- 硬约束遵守：不丢功能（GeoJSON 全程可用）、对等 cutover（复用 canonical builder）、不优雅降级糊弄（invalid→diagnostics+fallback）、未跑任何 docker compose / live stack、未 push、仅改本切片边界文件、无 DB migration。
- 闭环状态：代码侧最小闭环达成并已 focused 验证；本分支待主持 agent review 后合并。
