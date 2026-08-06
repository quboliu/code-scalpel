# 02 现状分析

## 关键路径与调用链

```
GET /graph/code
  -> code_graph.go: ReadCodeDisplayProjection(ctx, pid, budget)   [pkg/graph/neo4j]
       readInternalPackages / readProjectFiles / readPackageFileMembership /
       readAnchoredSymbolNodes / ReadProjectRelEdges / readInternalSourceImports
       -> assembleCodeDisplayProjection(raw, budget)  (纯函数：anchoring + 采样)
  -> BuildCardsUaCodeGraph(project, projection, version)           [pkg/api/graph]
       buildCardsUaPackageGroups(...) -> 每节点 group -> codeMeta.packageId -> layers
```

## cypher 实测的各语言节点结构（只读 live）

项目 ID：go-dogfood=971fb8c1 / go-prom=2e258f4b / ts-zod=ba927a56 /
py-fastapi=406d978f / cpp-leveldb=6455bdcd / c-redis=98970ff4 /
rust-tokio=55e05f18 / java-spring=6e807474。

### File 节点路径载体（决定 anchoring）

| 语言 | File 节点数 | `file`/`file_path`/`path` | `name` |
| --- | --- | --- | --- |
| go / ts | 483 / 390 / 345 | **满**（绝对路径 `/tmp/.../source/...`）| basename（如 `client.go`）|
| py / rust / c / cpp | 1129 / 720 / 608 / 135 | **空** | **满**（仓库相对路径，如 `tokio-.../benches/copy.rs`）|
| java | **0** | — | — |

### symbol→file anchoring 各方案覆盖率（关键决策依据）

| 语言 | anchored 符号 | via File-DECLARES | via File.name=symbol.file | via File.file=symbol.file |
| --- | --- | --- | --- | --- |
| py | 16171 | 16170 | 16170 | 0 |
| cpp | 3809 | 3733 | **3809** | 0 |
| rust | 3736 | 3736 | 3736 | 0 |
| go-dogfood | 6284 | 6196 | 0 | 6284 |
| ts-zod | 2675 | **0** | 0 | 2675 |

结论：
- `File.file == symbol.file`（路径匹配）覆盖 Go/TS 全量，joern 系为 0（File.file 空）。
- `File.name == symbol.file` 覆盖 joern 系全量（rust/cpp 100%，py 16170/16171），Go/TS 为 0（Go File.name=basename，symbol.file=全路径，故对 Go 是 0 匹配 → 加 name 回退对 Go 安全无害）。
- `File-DECLARES->symbol` 漏 ts（**0**，TS worker 不产此边）、漏部分 cpp(3733/3809)/go(6196/6284) → 单用 DECLARES 会回归 ts、丢符号。

### 包/层结构（决定分组）

| 语言 | Package 节点 | `Package-CONTAINS-File`（direct）|
| --- | --- | --- |
| py / cpp / c / rust | 1130 / 303 / 609 / 880 | **全 0** |
| java | 59（dotted 名 `org.springframework.aot`）| 0；改为 `Package-CONTAINS-Class/Interface/Enum` |

### Java 特例（实测）

- **0 File 节点**；符号 `file` 属性 = `.class` 字节码路径（如 `org/.../AotDetector.class`），且**多数 Method 的 file=NULL**。
- `.class` 路径属性**不可靠**：`SpringProperties`、`NativeDetector` 都被错标成 `AotDetector.class`。
- 无任何 compilation-unit / Directory 节点承载 `.class`/`.java` 路径。
- anchored 白名单符号实为 229864（"128" 是被截断假象，非真值）。

## 两个根因（已 cypher 复核）

### 根因 #1：symbol→file anchoring 是 Go 专属

`code_display_projection.go:359-372 fileByPathIndex` 只按 File 节点 `file`/`file_path`/`path` 建索引；
`:418` 用 `raw.fileByPath[s.file]` 解析。joern 系 File 这三属性全空、路径在 `name`，故索引为空 →
`symbolFile`/`symbolPackage` 空 → 符号无 fileId → 前端全丢。

### 根因 #2：层级分组是 Go 专属（且导致采样崩塌）

1. `readInternalPackages:224-234` 要求 `(:Package|:Module)` 且 `CONTAINS→File`；joern 系该边为 0 → 0 内部包。
2. builder `buildCardsUaPackageGroups:318-344` 仅对有 `packageForNode` 的 File 派生目录组；joern 系 File 无包归属 → 跳过 → 0 组 → 0 层。
3. 连带：projection 采样按 `symbolPackage` 分组（`:459`），joern 系全部 `symbolPackage=""` → 单一 "" 桶 → 超 `MaxSymbolsTotal=10000` 时被 `MaxSymbolsPerPackage=128` 截断成 128（py "128" 即此假象）。

地图 ground-truth（`map_geojson.go:253-256`）反例：`pkg := n.PackageID; if pkg==""{ pkg = path.Dir(n.FileID) }`——
按每个文件自己的目录分组，不依赖 Package-CONTAINS-File。本任务即把读模型对齐此 ground-truth。

## 影响上下游

- 上游：worker 产物（joern/Go/TS/SootUp）形状差异是病根来源，但本任务**不改 worker**，只让读模型语言无关地适配既有形状。
- 下游：前端 Cards 结构视图；java 仍将空（根因在 analyzer 层，本任务诚实标注）。
