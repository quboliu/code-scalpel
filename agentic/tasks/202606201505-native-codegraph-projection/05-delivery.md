# 05 交付总结：S-1 后端 Code Display Projection（部分完成 / 待 S-2·S-3）

## 状态

- **S-1 后端：已交付（code-complete + build/test/lint 全绿）**。
- S-2 前端 / S-3 live 验收：**未开始**（独立切片，主持编排）。整体任务**未闭环**。

## 已完成项（S-1）

1. 新 reader `pkg/graph/neo4j/code_display_projection.go`：`ReadCodeDisplayProjection` 6 个并行
   Cypher（内部 Package / File / anchored 符号 / package-file 成员 / 关系边 / internal-source IMPORTS）
   + 纯函数 `assembleCodeDisplayProjection`（displayDegree 内存算、分层采样、关系边诱导、internal→internal
   依赖聚合、role/edge 诊断、节点级 selectionReason）。去掉 typeOrder 偏置，函数/方法与类型平权。
2. DTO 加性扩展：`dependencyEdges`（package→package，`kind:'dependencyEdge'`）+ `diagnostics`
   （budget / truncated / totals.roles / totals.edges）+ codeMeta 新字段（color / displayDegree /
   selectionReason / spread / cohesion / symbolCount / fileCount / internalEdges / externalEdges）。
3. builder 增强：复用 `pkgColors` 家族色相、真实结构耦合度量（spread/cohesion，替代恒 0）、
   显式成员映射（非边诱导猜测）、IMPORTS 归一聚合成依赖边。
4. 缓存：response cache（marshaled bytes + etag，按 project，signature 含 version/scope/budget/policyVersion）
   + singleflight + HTTP ETag/gzip/304，对齐 map GeoJSON 缓存纪律。
5. `code_graph.go` 改用新 reader；**KnowledgeGraph / DomainGraph 取数零改动**（git diff 证据 + 单测无回归）。
6. 单测：reader 采样/聚合纯函数 3 例 + builder 合同 4 例；`go build ./...`、目标包 `go test`、vet、gofmt、
   golangci `--new-from-rev=HEAD`（0 新增）全绿。

## 未完成项 / 恢复上下文

- **S-2 前端**：`cardsUaCodeAdapter` 透传 color/spread/cohesion、消费 dependencyEdges、`buildUaCardsModel`
  处理依赖与诊断、WarningBanner 呈现 truncated。合同见 `04-verification.md` §2。本切片严格未碰 `web/`。
- **S-3 live 验收（主持）**：重部署后打真实 `/graph/code`，核对 native 对齐 GeoJSON 的
  Function/Method/CALLS 量级、dependencyEdges 非空、color 多样、truncated/diagnostics 正确。

## 验收结论

S-1 后端在 build / 单测 / vet / gofmt / golangci 层面达成验收（详见 04）；**症状级 live 对账属 S-3，未做**，
故整体标记"未闭环"。未 git push（按约束）。
