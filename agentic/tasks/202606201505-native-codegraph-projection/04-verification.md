# 04 验证说明：Code Display Projection 读模型（S-1 后端）

> 范围：build / 单测 / vet / gofmt / golangci（不部署）。live 对账（native vs GeoJSON 的
> Function/CALLS/dependency/color/truncated）= S-3 主持，本切片不做。

## 1. 改动文件清单

| 文件 | 性质 | 说明 |
|---|---|---|
| `pkg/graph/neo4j/code_display_projection.go` | 新增 | `CodeDisplayProjectionReader`：6 个并行 Cypher 读 + 纯函数 `assembleCodeDisplayProjection`（采样/displayDegree/dependency 聚合/诊断） |
| `pkg/graph/neo4j/code_display_projection_test.go` | 新增 | 纯函数单测：under-budget 全量、over-budget 采样+exported boost、internal/external import 聚合 |
| `pkg/api/graph/code_graph.go` | 重写 | service 改用新 reader + response cache + singleflight + ETag/gzip；handler bytes 输出 + 304 |
| `pkg/api/graph/code_graph_builder.go` | 重写核心 | 消费投影显式成员映射；色（`pkgColors`）；结构度量（spread/cohesion/counts）；selectionReason；dependencyEdges 归一聚合；diagnostics |
| `pkg/api/graph/code_graph_types.go` | 扩展 | DTO 加 `dependencyEdges` + `diagnostics`（budget/truncated/totals） |
| `pkg/api/graph/service.go` | 扩展 | `codeGraphCache` + `cardsUaCodeGroup` singleflight + get/set helper |
| `pkg/api/graph/code_graph_test.go` | 重写 | builder 测试迁到投影合同 + 新增依赖/诊断/色断言 |

KnowledgeGraph / DomainGraph 取数文件（`knowledge_facts.go` / `knowledge_graph.go` / `knowledge_graph_builder.go` / `domain_graph.go` / `domain_graph_builder.go`）**零改动**。

## 2. 响应 DTO 合同（前端 S-2 / G4 据此消费）

> 加性扩展：既有 `nodes/edges/layers/tour` 形状不变；新增 `dependencyEdges` + `diagnostics`；`codeMeta` 增字段。

```jsonc
{
  "version": "1.0.0",
  "kind": "code",
  "project": { "name": "...", "languages": ["go"], "frameworks": [], "description": "...", "analyzedAt": "<version>", "gitCommitHash": "<version>" },

  "nodes": [{
    "id": "func:pkg/agent.Run",
    "type": "function",                 // 展示词汇：module/file/function/class
    "name": "Run",
    "filePath": "pkg/agent/agent.go",   // omitempty
    "lineRange": [12, 40],              // omitempty
    "summary": "...",
    "tags": ["symbol", "function", "pkg/agent"],
    "complexity": "simple|moderate|complex",
    "languageNotes": "Language: Go",    // omitempty
    "codeMeta": {
      "role": "package|file|symbol",    // 权威结构角色（前端依赖）
      "originalType": "Function",       // 原始 Neo4j label
      "degree": 3,                      // symbol=关系度; package=fileCount; file=symbolCount
      "sourceId": "func:pkg/agent.Run",
      "selectionReason": "all|top_degree|entrypoint|package_min",   // 节点级采样诊断（必带）
      "packageId": "pkg/agent",         // 归一后的干净分组 id（= layer 名 = dependencyEdge 端点）; 空则省略
      "fileId": "file:...",             // symbol/file; 空则省略
      "loc": 28,                        // >0 才带
      "qualifiedName": "...",           // 有才带
      "communityId": "...",             // 有才带
      "color": "#3b82f6",               // 家族色相（pkgColors）; 算到才带
      // role=symbol 额外:
      "displayDegree": 3,               // 本次读出关系边在内存算的度
      // role=file 额外:
      "symbolCount": 12,
      // role=package 额外:
      "symbolCount": 84, "fileCount": 6,
      "internalEdges": 40, "externalEdges": 12,
      "spread": 0.23, "cohesion": 0.77  // 结构耦合度量（替代恒 0 spread）
    }
  }],

  "edges": [{                            // 仅 symbol↔symbol 行为关系（含义不变）
    "source": "func:a", "target": "func:b",
    "type": "calls|returns|implements|inherits|...",
    "direction": "forward", "description": "CALLS", "weight": 0.9
  }],

  "dependencyEdges": [{                   // 新增：package→package（IMPORTS 聚合，非 symbol relation）
    "source": "pkg/agent",               // 干净分组 id（= layer 名 / codeMeta.packageId）
    "target": "pkg/tool",
    "sourceRole": "package", "targetRole": "package",
    "relType": "imports", "count": 3
  }],

  "layers": [ { "id": "layer:pkg/agent", "name": "pkg/agent", "description": "...", "nodeIds": [...] } ],
  "tour":   [ { "order": 1, "title": "...", "description": "...", "nodeIds": [...], "languageLesson": "..." } ],

  "diagnostics": {                       // 新增：预算/采样诚实信封
    "budget": { "maxSymbolsTotal": 10000, "maxSymbolsPerPackage": 128, "minSymbolsPerPackage": 20, "policyVersion": "code-projection-v1" },
    "truncated": false,
    "totals": {
      "roles": { "package": {"available":93,"returned":93}, "file": {"available":483,"returned":483}, "symbol": {"available":6284,"returned":6284} },
      "edges": {
        "calls":      {"available":1597,"returned":1597},
        "returns":    {"available":1373,"returned":1373},
        "implements": {"available":40,"returned":40},
        "embeds":     {"available":12,"returned":12},
        "dependency": {"available":412,"returned":250}   // available=全部 internal-source IMPORTS（含外部目标）; returned=internal→internal 保留数
      }
    }
  }
}
```

说明：
- `totals.edges` 的 key 是小写 relType（calls/returns/implements/embeds）+ `dependency`。
- 超预算（anchored 符号 > maxSymbolsTotal）时 `truncated=true`，每包按 `(exported, displayDegree, loc, start_line, name)` 取 top-`maxSymbolsPerPackage`，节点 `selectionReason` ∈ {entrypoint(exported boost), package_min(每包最小代表), top_degree, all}。`exported` 字段仅 Go 有 → 非 Go 无 entrypoint boost（不假装）。

## 3. 验证结果

| 项 | 命令 | 结果 |
|---|---|---|
| 构建（全仓库） | `go build ./...` | **PASS**（exit 0） |
| 单测（目标包） | `go test -count=1 ./pkg/api/graph/... ./pkg/graph/neo4j/...` | **PASS**（两包 ok） |
| 新 reader/采样/聚合单测 | `go test -v -run CodeProjection ./pkg/graph/neo4j/...` | 3/3 PASS（FullWhenUnderBudget / SamplesWhenOverBudget / AggregatesInternalImports） |
| code builder 合同单测 | `go test -v -run CardsUaCodeGraph ./pkg/api/graph/...` | 4/4 PASS（含 NoContent 204 / Authorization 403 / Roles+色+诊断 / Normalizes+Dependencies） |
| Knowledge/Domain 无回归 | `go test -run 'Knowledge|Domain' ./pkg/api/graph/...` | **PASS**（取数文件零改动，见下） |
| vet | `go vet ./pkg/api/graph/... ./pkg/graph/neo4j/...` | **PASS**（exit 0） |
| gofmt | `gofmt -l <changed>` | 干净（空输出） |
| golangci 新增告警 | `golangci-lint run --new-from-rev=HEAD ...` | **0 issues**（基线 26 个 pre-existing 不在改动行，CI only-new 不门禁） |

## 4. KnowledgeGraph / DomainGraph 无回归证据

- `git diff --stat HEAD -- knowledge_facts.go knowledge_graph.go knowledge_graph_builder.go domain_graph.go domain_graph_builder.go` → 空（零改动）。
- `code_graph.go` 已改用 `s.neo4jClient.ReadCodeDisplayProjection`；`domain_graph.go:67` 与 `knowledge_graph.go:84` 仍调 `getCardsUaKnowledgeBaseGraph`（语义不变）。
- `Knowledge|Domain` 单测全绿。

## 5. 未做 / 交棒

- **live 对账（S-3 主持）**：重部署后打真实 `/graph/code`，核对 native 是否对齐 GeoJSON 的 Function/Method/CALLS 量级、dependencyEdges 非空、color 多样、truncated 与诊断正确。本切片只到 build/test/lint。
- **前端（S-2）**：`cardsUaCodeAdapter` 透传 `color/spread/cohesion`、消费 `dependencyEdges`（`kind:'dependencyEdge'`）、`buildUaCardsModel` 处理依赖与诊断、WarningBanner 呈现 truncated。本切片严格不碰 `web/`。
- **lazy-load scope 扩展**：协议已为 `scope` 预留（cache key 含 scope），v1 固定 project。

## 6. live 验收结果（S-3，主持执行）

合并 G3+G4 入 main、部署 server+frontend 到 :3000、真实 curl + Chromium：

### native CodeGraph 与 GeoJSON ground truth 精确对等（dogfood `/graph/code`）

| 指标 | 重设计前 | **重设计后** | GeoJSON | |
|---|---|---|---|---|
| 节点 | 2000(截断) | **6860** | — | |
| Function | 36 | **1629** | 1629 | 精确对等 |
| Method | 0 | **2283** | 2283 | 精确对等 |
| CALLS | 0 | **1597** | 1597 | 精确对等 |
| package 颜色 | 1 | **93** | 93 | 精确对等 |
| symbol returned | 1324 | **6284/6284** | 6284 | 全量不截断 |
| dependencyEdges | 0 | **325** | — | 新增 |
| diagnostics.truncated | 无 | **false**（policyVersion=code-projection-v1） | — | 正确 |

zod `/graph/code`（旁证 reader 通用）：Function 0→**821**、Method 0→**392**，truncated=false（symbol 2675 全返）。

前端：dogfood Cards 页 `SIDEBAR_READY=true`、`statusPanelText=null`、**console error 0**，layer 卡片多色边框（93 色生效）。

**结论**：函数饿死根因**已根本解决并 live 精确对等 ground truth** —— "空心类型骨架"成为完整代码结构图（函数/方法/调用/包依赖/多色/采样诊断齐全）。

### Track 1（TS 包归属）live 状态
- fix 已由**红绿真 worker 测**证明（旧 worker 单包+typescript/lib 泄漏 FAIL；新 worker 3 包零泄漏 PASS）。
- **live zod 未体现**：zod 经 seed 进库（固定 facts=老 worker 输出），server 重启不重跑 worker；`POST /projects/:id/analyze` 的 language oneof=`go java python c cpp rust` **不含 typescript**，无法走标准 API 重分析 zod。要 live 体现需用新 worker-ts 重生成 zod facts（re-seed）。**seed/analyze-API 工具链限制，非 Track1 缺陷。**
- 独立 follow-up：analyze API language enum 补 typescript（TS 分析经 worker-ts 存在但未在 analyze API 暴露）。
