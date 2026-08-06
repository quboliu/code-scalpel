# 跨语言代码图谱深度审计（NQ-2 follow-up，全程 runtime 背书）

> 范围：8 个 seed 项目（go×2 / ts / py / cpp / c / rust / java）× native CodeGraph + map + 其它端点。
> 方法：只读 Cypher（neo4j 容器内）+ 只读 curl :8080 + 读源码。host 已 curl 复核 B1/A7/baseline 全部属实。

## 一句话结论
代码图谱问题**大头在上游 analyzer，不在 projection**。Joern→IR 转换器 `cpg-to-ir.sc` 是单一最大缺陷源（OOP 偏置 + 分析整个上传归档含 deps/docs/tests）。地图"ground truth" **8 个里只有 1 个**（go-dogfood）成立。

## host 复核坐实的 baseline（X1 部署前）
| 项目 | native 符号/带fileId/层 | map |
|---|---|---|
| go-dogfood | 6284/6284/93 | 200 (19MB) |
| go-prom | 8178/8178/104 | 404 |
| ts-zod | 2662/2662/36（0 依赖边）| 404 |
| py-fastapi | 128/**0**/0 | 404 |
| cpp-leveldb | 3809/**0**/0 | 404 |
| c-redis | 128/**0**/0 | 200 但 632B 空 |
| rust-tokio | 3736/**0**/0 | 404 |
| java-spring | 128/**0**/0 | 404 |

go-dogfood `/graph` 泄漏 693 处 `/tmp/job-` 沙箱路径（A7 坐实）。

## 排序发现（按修复层 + 重量级）

### ANALYZER/WORKER 层（根、最高杠杆——projection 修只能掩盖）
- **A1 [HIGH] Joern 类型映射 OOP 偏置**：`cpg-to-ir.sc:338-347` 对 `code` 子串匹配定类型。C 的 13096 个 TYPE_DECL 全判 "Class"（实为函数 get_dbits/build_fp…）；Rust struct 被劈成 Class+Interface，enum 塌成全库仅 1 个。修：语言感知映射（C: TYPE_DECL→Struct/丢 `<global>`；Rust: 从真实 frontend item kind 派生 struct/enum/trait）。
- **A2 [HIGH] 包层对 C/Python 全坏**：`cpg-to-ir.sc:341` NAMESPACE_BLOCK→Package，但 Joern 对 C/py 每文件吐一个 `<global>`。py 1130 包全 `<global>`、c 609 全 `<global>`、cpp 部分、rust 113 `<unresolvedNamespace>`。修：从目录结构派生包（对标 map 的 path.Dir），不信 Joern `<global>`。
- **A3 [HIGH] 无 source-scoping，图被 deps/docs/tests 淹没**：`pkg/analyzer/joern/analyzer.go` frontend 跑整个 rootDir。fastapi 仅 44/1129 文件(3.9%)是库代码（681 docs_src + 382 tests）；redis 421/608(69%)是 vendored deps。"16171/29432 符号"约 96% 非库噪音。修：分析前 source-scoping（排除 deps/vendor/node_modules/docs/tests/benches）。
- **A4 [HIGH] Java 0 File 节点 = 字节码分析**：spring 无 File 标签，每符号 `file`=`.class` 路径（6106 .class/0 .java）。SootUp 不吐源码 File facts → projection 无可锚定。上游修（SootUp SourcePath / JDT fallback，对应 v1_3_java_source_known_issue）。
- **A7 [HIGH] Go 泄漏沙箱绝对路径进 live API**：go-dogfood 693 / go-prom 740 处 `/tmp/job-<uuid>/source/…` 写进 `file` 属性。同 NQ-2 #3 类，但当下 live 在 Go。修：Go analyzer 相对化 file + re-seed。
- **A5 [MED] CFG 分支边非 Go 严重失衡**：Java 85/8100、py 1154/168（CFG_TRUE/FALSE 应配对）= 分支抽取不全。
- **A6 [MED-HIGH] File-path 契约跨 analyzer 不一致**：Go `file`=绝对、TS=相对、Joern `file`=空+`name`=全相对路径、Java 无 File。无 canonical `file_path`。修：IR 定义统一 File-path 契约，各 analyzer 遵守。

### PROJECTION 层
- **B1 [CRITICAL] map ground-truth 仅 1/8 成立**：仅 go-dogfood 有完整 layout（483 File 带 layout_*）；其余 7 个无 building-box layout（layout 流水线 ComputeProjectLayout 5min 超时 / 新 seed 项目从未触发）。`worker.go:160/204`。
- **B2 [CRITICAL] 部分 layout 静默返回 200-空**：redis 有 layout_version + 12 LayoutCommunity 但 0 节点有 layout_block_*。404-gate `map_geojson.go:60` 见 version 就放行，几何 reader 读到 null → 空 200。gate 与 reader 对"可用 layout"定义不一致。修：gate 改判 building 几何存在。
- **B3 [MED-HIGH] ReadProjectSymbols 对 AST-带-file 的 analyzer 洪泛（Java 地图炸弹）**：`symbols.go:37-77` 黑名单没含 BasicBlock/Variable/Constant/Parameter/Result。Java/SootUp 98% 节点带 file → 348113 "房间"仅 ~7287 真符号。现因 Java 无 layout 被掩盖，一旦 Java 有 layout 即爆。修：改**白名单** symbol-like 标签。
- **B4 [MED-HIGH] domain graph builder Go 偏置**：`domain_graph_builder.go:472-473` 硬编码 Go/JS 目录约定、只按 `/` 分。Java 点分包不分、C/py `<global>` 全塌一个 domain。修：语言感知 domain keying。

### 非缺陷（反夸大已验证）
- 重复边：go-prom 16631 并行边 99.9% 是 CALLS（不同 call site），结构边 0 重复，map `RETURN DISTINCT`。合理。
- knowledge graph：8 语言全 200，builder 语言无关，无 Go 偏置。
- Joern CONTAINS 爆量：AST 粒度，已知取舍（project_joern_edge_granularity）。

## 修复波次（host 编排）
- **Wave A（进行中）**：X1 projection 锚定 + X2 继承边 → 非 Go native 非空（仍噪音）。
- **Wave B（上游 Joern 根因）**：A1+A2+A3（cpg-to-ir.sc + joern/analyzer.go）→ rebuild worker-joern + re-seed rust/cpp/c/py → 干净 facts。
- **Wave C（projection 健壮 + 地图）**：B2 map gate、B3 白名单、B4 domain、B1 重触发 layout。
- **Wave D（Java + Go 路径）**：A4 SootUp 源码模式（最难）、A7 Go 相对化。
- **收口**：8 语言 × (native + map + domain) 全绿 live 验收。
