# 05 交付总结：Code Display Projection 读模型

> 本任务分多切片交付。本文件记录 **S-2 前端切片** 的落盘交付；S-1（后端 reader/采样/诊断/dependency 聚合）、S-3（live 验收）另行记录。

## S-2 前端切片（native CodeGraph projection 消费）

### 目标回顾

后端 S-1 已交付加性扩展的响应合同（既有 `nodes/edges/layers/tour` 形状不变，新增 `dependencyEdges`、`diagnostics`，并在 `codeMeta` 上补 `color` 与一批结构度量）。本切片让 cards 前端**消费**这些新字段：透传分组色、用真实 spread/cohesion 替代恒 100% cohesion、把 package→package 依赖画成箭头、在采样（truncated）时通过 WarningBanner 明确告知用户「这是采样视图」。

切片严格遵守加性扩展：不破坏既有 `relEdge`/feature/中性合同，不动 map GeoJSON 路径，不优雅降级。

### 变更点（按文件）

1. **类型** `cards/lib/cardsUaGraphTypes.ts`
   - `CardsUaCodeMeta` 加 `selectionReason?/color?/displayDegree?/symbolCount?/fileCount?/internalEdges?/externalEdges?/spread?/cohesion?`。
   - 新增 `CardsUaCodeSelectionReason`（`all|top_degree|entrypoint|package_min`）+ 常量数组。
   - 新增 `CardsUaDependencyEdge`（`source/target/sourceRole/targetRole/relType/count`）。
   - 新增 `CardsUaDiagnostics`（`budget/truncated/totals`）及其子类型。
   - `CardsUaCodeGraph` 交叉扩展 `dependencyEdges?` + `diagnostics?`（可选，不影响既有 guard 通过/失败判定）。

2. **解析** `cards/lib/cardsUaGraphGuards.ts`
   - 新增伴生解析器 `parseCardsUaDependencyEdges` / `parseCardsUaDiagnostics`（以及 `isCardsUaDependencyEdge`）。
   - 设计要点：**不改 `isCardsUaCodeGraph` 的通过/失败逻辑** —— 新字段畸形绝不否决一张本来合法的图。dependencyEdges 逐条校验、坏条目丢弃；diagnostics 畸形则退化为 `undefined`；legacy 图返回 `[]` / `undefined`。

3. **adapter** `cards/lib/cardsUaCodeAdapter.ts`
   - `districtFeature`/`buildingFeature`/`symbolFeature` 透传 `color`（来自 `codeMeta.color`）；district 额外透传 `spread/cohesion/symbolCount/fileCount/internalEdges/externalEdges/selectionReason`；symbol 的 `degree` 优先取 `displayDegree`。
   - 新增 `dependencyEdgeFeature`：把后端 `dependencyEdges` 投成中性合同 `kind:'dependencyEdge'`（端点 = 干净 packageId = layer 名），**不塞进 `relEdge`**。
   - 把 `diagnostics` 通过 `CardsStructuralInput.properties.diagnostics` 带出给 builder。
   - `readCodeMeta` 读全部新字段；新增 `optionalSelectionReason` 校验。

4. **builder** `cards/lib/cardsModel.ts`
   - `CardsEdgeKind` 加 `'dependency'`；`CardsPackage` 加 `cohesion?/symbolCount?`；`CardsGraphModel` 加 `diagnostics?`；`CardsStructuralInput.properties` 加 `diagnostics?`。
   - `parseStructuralInput` 新增 `dependencyEdge` 分支 → `rawDependencies`；district 读 `cohesion/symbolCount`。
   - `aggregateDependencyLayerEdges`：overview 把 package→package 依赖按所属 **layer 节点** 聚合成 layer→layer 箭头（跨层才画；同层留给 package 级）。
   - `aggregateDependencyPackageEdges`：layer 视图内把同层两个 package 之间的依赖画成 package→package 箭头。
   - 依赖箭头有方向（`markerEnd` 箭头）、蓝色虚线，和琥珀色 call/aggregated 边视觉区分；`relType='imports'` 归入既有 `structural` 类目（默认开），不会被默认过滤隐藏。
   - 包卡片：`packageCohesionPct` 优先用真实 `cohesion`（无则由 spread 推导，兼容 GeoJSON 路径）；`packageSymbolCount` 优先用真实 `symbolCount`。
   - `parseGraphDiagnostics` + `sampledViewIssue`：`truncated` 时产出一条 `level:'dropped' / category:'sampled-view'` 的 `CardsGraphIssue`，message 带 budget 数字与 `showing X of Y symbols`。

### dependencyEdge 从合同到画面的流向

后端 `dependencyEdges[{source,target,relType,count}]`
→ guards `parseCardsUaDependencyEdges`（逐条校验）
→ adapter `dependencyEdgeFeature` 投成 `kind:'dependencyEdge'` 中性 feature
→ builder `parseStructuralInput` 收进 `rawDependencies`
→ `aggregateDependencyLayerEdges`（端点解析到 layer 节点，跨层聚合）进 `overviewEdges`
→ `aggregateDependencyPackageEdges`（同层 package 对）进各 layer 的 `packageOverviewByLayer` 边
→ React Flow 默认边渲染（无自定义 edgeTypes）按 `style`+`markerEnd` 画成蓝色方向箭头。

### 诊断如何接进 WarningBanner

走既有 `model.issues` 注入路径，无需新增组件接线：`buildUaCardsModel` 在 `truncated` 时 `issues.add(sampledViewIssue(...))`
→ `CardsGraphView` 既有 `allIssues = [...model.issues, ...knowledgeSourceIssues, ...domainSourceIssues, ...runtimeIssues]`
→ `<CardsWarningBanner issues={allIssues} />`。
采样通知 `level:'dropped'` 走非致命的 warn 样式（非 fatal 红），展开后逐条显示 `sampled-view` 类目与含 budget 数字的 message，明确「这是采样视图，部分符号未展示」。

### 验证

- 新增 `web/app/src/__tests__/codesets/ua-cards-code-native-projection.test.tsx`（9 用例）：guards 解析新字段且畸形不否决整图；color 透传到 package/file 卡片；真实 spread/cohesion/symbolCount 消费（卡片显示 `77% cohesion` 而非 100%）；symbol degree 取 displayDegree；跨层依赖 → overview layer→layer 箭头；同层依赖 → layer 视图 package→package 箭头；truncated → `sampled-view` issue 带 budget 数字；truncated=false 不产 issue；WarningBanner 渲染采样通知。
- `npm test -- ua-cards`：**59 文件 / 277 用例全绿**（含既有 adapter/model/banner/contracts 无回归）。
- `npm run build`：**Compiled successfully + 类型校验通过，exit 0**；新字段类型全通；无新增 lint 报错（既有 warning 均在无关文件）。

### 兼容性 / 范围纪律

- 仅改 cards 前端边界文件（types/guards/adapter/model）+ 新增 1 个测试文件。
- 加性扩展：legacy 图（无新字段）行为不变；map GeoJSON 路径不受影响。
- 未跑 docker / 未部署 / 未 push（按任务约束）。

### 闭环结论

S-2 前端切片**已闭环**：合同新字段端到端消费（色/度量/依赖箭头/采样诊断），单测 + build 双绿。后续 S-3 live 验收（重部署 → /graph/code 实际观测 Function/CALLS/dependency/color/truncated）由主持侧推进。
