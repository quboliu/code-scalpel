# 04 验证记录

## 文档信息

- Task ID: 202606200026-ua-cards-native-codegraph-source
- 日期: 2026-06-20
- 验证方式: focused tests + 生产构建（按 P 级铁律不跑 Docker Compose、不起 live stack、不部署）

## 1. 构建验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 后端单包编译 | `go build ./pkg/api/graph/` | 通过（EXIT 0） |
| 后端全量编译 | `go build ./...` | 通过（EXIT 0） |
| 前端依赖安装 | `npm install`（web/app） | 通过（node_modules 此前缺失） |
| 前端生产构建 | `npm run build` | 通过，`✓ Compiled successfully`，EXIT 0 |

前端构建 ESLint：仅既有 `react-hooks/exhaustive-deps`、`@next/next/no-img-element` 等历史 warning；本切片新增/修改文件（`cardsUaCodeAdapter.ts`、`cardsUaCodeApi.ts`、`cardsUaGraphTypes.ts`、`cardsUaGraphGuards.ts`、`CardsGraphPage.tsx` 及三个测试）零新增 warning。

## 2. 测试验证

### 2.1 后端 focused test

命令：`go test ./pkg/api/graph -run 'CardsUaCode|GetCardsUaCode' -v`

| 用例 | 断言 | 结果 |
| --- | --- | --- |
| `TestGetCardsUaCodeGraphReturnsNoContentWhenProducerIsNotReady` | neo4jClient 为 nil 时返回 204 且空 body | PASS |
| `TestGetCardsUaCodeGraphKeepsProjectAuthorization` | 非 owner 访问返回 403 | PASS |
| `TestBuildCardsUaCodeGraphDerivesPackageFileSymbolRoles` | package/file/symbol 三角色派生、codeMeta(role/packageId/fileId/originalType/sourceId)、containment 边不进 edges、dangling CALLS 丢弃、symbol→symbol CALLS 保留为 `calls`、weight∈[0,1]、两个 package 层、tour 非空、JSON 可序列化 | PASS |

合计 3/3 PASS。后端 domain/knowledge 回归（`-run 'CardsUaDomain|CardsUaKnowledge'`）无回归。

### 2.2 前端 focused test

命令：`npx vitest run ua-cards-code-native-adapter ua-cards-code-source-api ua-cards-code-source-fallback`

| 测试文件 | 用例数 | 关键断言 | 结果 |
| --- | --- | --- | --- |
| `ua-cards-code-native-adapter.test.ts` | 4 | 合法 CodeGraph 投射出对等结构模型（packages/files/symbols/relations、symbol.kind=originalType、project.name）；非法输入 fail-closed 返回 model=null + `invalid_graph`；无 fileId symbol 丢弃 + `unanchored_symbol`；dangling edge + `dangling_edge` | PASS |
| `ua-cards-code-source-api.test.ts` | 6 | 首个可用 endpoint loaded；404 逐个回落到 missing 且 benign 不产 issue；204→missing；坏 JSON→invalid；越界 payload→`invalid_graph`；adapter 修正→loaded + auto-corrected issue | PASS |
| `ua-cards-code-source-fallback.test.tsx` | 4 | native 可用时渲染 native 模型且**不**请求 GeoJSON；native missing→回落 GeoJSON 模型且请求 GeoJSON；native invalid→不白屏、回落 GeoJSON 且 banner 出 `code-source` 诊断；native missing+GeoJSON 404→保持切片 I 的 `empty` 状态（`ua-cards-status-main` data-state=empty） | PASS |

合计 14/14 PASS。

### 2.3 共享文件与切片 I 回归

命令：`npx vitest run ua-cards-graph-contracts ua-cards-domain-source-api ua-cards-knowledge-source-api ua-cards-domain-native-adapter ua-cards-knowledge-native-adapter ua-cards-desktop-layout-parity ua-cards-dashboard-shell ua-cards-model`

结果：8 文件 33/33 PASS。`cardsUaGraphTypes.ts` 加 `CardsUaCodeMeta`/`codeMeta?`、`cardsUaGraphGuards.ts` 加 `parseCardsUaCodeGraph` 均为加性改动，未破坏既有 graph contracts；切片 I 的 desktop-layout-parity / dashboard-shell 不受 `CardsGraphPage` native-first 改写影响（两者直接渲染 `CardsGraphView`/`CardsShellMessage`，不经过 page 的 fetch 编排）。

## 3. 冒烟验证

本任务按 P 级铁律不部署、不起 live stack。live 冒烟（真实 Neo4j 项目打 `/graph/code` 看响应大小与延迟、Cards 页 native badge/banner）留待后续合并/部署任务执行。

## 4. 验收对照

| 编号 | 验收项 | 通过标准 | 实测 |
| --- | --- | --- | --- |
| AC-1 | 后端 endpoint | `/graph/code` 返回 UA CodeGraph 或 204/鉴权错误 | 通过（204/403 测试 + builder 测试） |
| AC-2 | 前端 source 优先级 | native loaded 时不依赖 GeoJSON 构建结构模型 | 通过（fallback 测试断言 native 时不请求 GeoJSON） |
| AC-3 | fallback | native missing/invalid/request_error 时仍可走 GeoJSON | 通过（fallback 测试 + invalid 不白屏） |
| AC-4 | 兼容现有功能 | Search/export/path/tour 仍消费同一个 `CardsGraphModel` | 通过（adapter 复用 canonical `buildUaCardsModel` 产出同型模型；33 例回归无破坏） |
| AC-5 | 测试覆盖 | focused tests 覆盖 adapter/API/fallback/backend builder | 通过（后端 3 + 前端 14） |

## 5. 验证结论

构建与所有 focused tests 通过，无回归。GeoJSON fallback 保留可用，invalid native 不白屏（diagnostics + fallback），切片 I 的 loading/empty/layout 状态未被破坏。符合 P 级最小纵切验收。未覆盖项仅为 live 冒烟（按约束不部署）。
