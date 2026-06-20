# 03 方案设计：Code Display Projection 读模型

> 本方案经 Claude（主持）与 Codex（评审）两轮辩论收敛定案。核心：给 code 视图一条**专属的、有预算的 display projection 读模型**——不是知识 sampler，不是 raw fact dump。**v1 = `project-level bounded projection`**，lazy-load 为同一协议把 `scope` 从 project 扩到 package/neighborhood/path 的预留下一步。

## 设计目标
1. 直击根因：code 视图拥有自己的取数语义，不复用知识取数的类型偏置。
2. 取**display projection**（anchored 内部符号 + 行为关系），有明确预算与截断诊断。
3. **v1 绝不自称"完整结构图"**——超预算时响应显式标注采样（scope/budget/totals/truncated）。埋雷的不是"暂不做 lazy-load"，而是"不带诊断"。
4. 协议形状为 lazy-load 预留；颜色/度量一并补。

## 候选方案对比
| 方案 | 描述 | 结论 |
|---|---|---|
| A 复用知识取数加参数 | 把 typeOrder/cap 参数化成万能取数器 | 否——把错误抽象制度化 |
| B 完整 fetch + render budget | 取全量事实下发 | 否——前端建全量模型，规模炸弹（Codex 戳破） |
| C **专属 bounded display projection reader** | code 专属 Cypher + 预算 + 诊断 + 可扩展 scope | **是** |

## 协议定案（实施依据）

### 1. 节点选取
- **保留**：全部内部 `Package` / `File`；anchored 内部符号（`id`/`file`/`start_line` 非空、非 Deleted）。
- **符号类型保留**：`Function` `Method` `Class` `Struct` `Interface` `Enum` `NamedType` `TypeAlias` `Constant` `Variable`。
- **排除**：`Field` `Parameter` `Result` `BasicBlock` `TypeParam`；外部无 file 节点；`Package`/`Module`/`Directory` 不作 symbol。
- generated/vendor **不硬编码删**：打 `codeMeta.generated/vendor` 诊断或权重降级，不偷删。

### 2. 边选取 + IMPORTS 聚合
- **symbol↔symbol v1 只取**：`CALLS` `RETURNS` `IMPLEMENTS` `EMBEDS`（不取 `REFERENCES` 噪音；`READS/WRITES` 后续作开关，不进默认）。
- **IMPORTS 不伪造成 symbol relation**：后端聚合成 **package→package dependency**（用于 overview/layer 依赖）；file→file 可选，v1 可不下发。
- **前端中性合同新增 `kind:'dependencyEdge'`**：字段 `sourceRole/targetRole/source/target/relType/count`。**不塞进 `relEdge`**（否则语义混乱）。需扩展 `cardsUaCodeAdapter` 和 `buildUaCardsModel`。

### 3. 分层采样（bounded projection）
- 默认：anchored symbol 总数 ≤ `maxSymbolsTotal` → 返**全量** anchored symbols。
- 超限：**全 package/file 保留**；symbol 按 package 分层采样。
- 初始预算：`maxSymbolsTotal=10000`、`maxSymbolsPerPackage=128`、`minSymbolsPerPackage=20`。
- 排序：`displayDegree desc, loc desc, start_line asc, qualified_name/name/id asc`。
- `displayDegree`：**不在 Neo4j 全图动态算 degree**；用本次读出的 relevant relEdges 在**内存里算**（仅统计内部 anchored symbol 上的默认关系类型），或后续分析阶段预存。
- entrypoints/exported：有可靠字段才加 selection boost，没有别假装。

### 4. 响应诊断（必带）
- `totals`：按 role 和 edgeType 的 `available/returned`。
- `budget`：`maxSymbolsTotal/maxSymbolsPerPackage/policyVersion`。
- `truncated: true|false`。
- 节点级 `codeMeta.selectionReason`：`all`/`top_degree`/`entrypoint`/`package_min`。
- 前端 WarningBanner 呈现 truncated/budget（超预算时明确告诉用户"这是采样视图"）。

### 5. 缓存（v1 就做）
- service response cache + singleflight；cache key 含 `projectID/version/scope/budget/policyVersion`。
- HTTP 层 ETag/gzip，对齐 map GeoJSON 的缓存纪律。
- 缓存 marshaled bytes + etag（不是缓存 Go struct 每次重 marshal）。

### 6. 三视图基建分层
- **不**把 knowledge sampler 参数化成万能取数器。
- **共享**：auth、project access、version、cache/singleflight helper、DTO 基础类型、HTTP ETag/gzip helper。
- **各自拥有**：Cypher、节点集、边集、预算语义、截断诊断。
- 命名：`KnowledgeFactsReader` / `CodeDisplayProjectionReader` / `DomainProjectionReader`（不叫 `BaseGraphService`，不过度承诺）。

### 7. builder 增强（顺带质量项）
- `BuildCardsUaCodeGraph` 复用地图侧 `pkgColors()`（`map_geojson.go:648-686`）给包算家族色相 → 写入 `codeMeta.color`；adapter `districtFeature`/`buildingFeature` 透传 color。
- 真实结构度量（替代恒为 0 的 spread/100% cohesion）：用 native 可算的代理（如包内符号碎片化 / degree 分布），不强行复现 geographic spread。

## 实施切片
| 编号 | 切片 | 类型 | 被阻于 | 验证 |
|---|---|---|---|---|
| S-1 | 后端 CodeDisplayProjectionReader（Cypher+采样+诊断+dependency 聚合）+ 基建分层 + builder 增强（色/度量）+ 缓存 | AFK | — | Go test + 不破坏 Knowledge |
| S-2 | 前端 dependencyEdge 合同 + adapter 消费新字段 + buildUaCardsModel 处理 + 诊断呈现 | AFK | S-1 合同 | Vitest |
| S-3 | live 验收 | HITL/主持 | S-1,S-2 | 重部署 → /graph/code 看 Function/CALLS/dependency/color/truncated |

## 兼容性 / 回滚
- 新 reader 与 knowledge/domain 取数并列，**不改它们**；KnowledgeGraph 必须无回归。
- 前端中性合同**加性**扩展（dependencyEdge），既有 relEdge/feature 不变。
- 回滚：code_graph.go 改回 `getCardsUaKnowledgeBaseGraph` 即恢复旧行为（保留旧路径一个版本周期）。

## P 级附加（公共接口/读模型变更）
- 风险：新 Cypher 性能（大项目）、displayDegree 内存算的开销、缓存一致性（version key）。
- 灰度：新 reader 上线后 live 对照 dogfood 的 native vs GeoJSON 节点/边/色对账。
- 监控：/graph/code 响应大小与延迟、truncated 比例、cache 命中。
