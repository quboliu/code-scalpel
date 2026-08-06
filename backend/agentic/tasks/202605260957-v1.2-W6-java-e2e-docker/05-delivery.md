# 05-交付：v1.2 W6 — Java JDT e2e in docker

> task-id：202605260957-v1.2-W6-java-e2e-docker

## 状态

⚠️ **部分闭环**：代码层与 e2e harness 已 ship；真跑 snapshot 仍有 6 NT + 19 ET 短缺，留 W6.1 follow-up。

## 变更总览

### 主线 A：e2e harness ✅

- `cmd/spike-jdt/main.go`：独立 binary，封装 `javajdt.JdtAnalyzer.Analyze`，落 IR JSON snapshot
- `scripts/spike-java-e2e.sh`：docker 套壳；自动 build cs-spike-java:v1.2 镜像 + 跑 binary + jq 验证 ≥12 NT + ≥21 ET
- e2e 在本机 docker 内真跑成功（jdt.ls 启动 + Analyze 完成 + snapshot 落盘）

### 主线 B：词表代码层 ✅

- +1 NodeType：`MODULE`（`pkg/analyzer/javajdt/module.go`：jdt.ls kind=Module + `module-info.java` regex 兜底）
- +6 EdgeType：
  - `CAPTURES`（`pkg/analyzer/javajdt/lambdas.go`：lambda regex + enclosing scope）
  - `INSTANTIATES` / `READS` / `WRITES` / `LAUNCHES` / `REFERENCES`（`pkg/analyzer/javajdt/expressions.go`：源码 regex Tier 2 启发）
- analyzer.go 加 5 处 W6 边产出 hook + `analyzerVersion = "javajdt-w6"`
- symbols.go 加 `lspKindModule` 识别 + 接 `moduleNodeFromSymbol`
- fixture：`module-info.java` / `Sample2.java` 新增 + `Sample.java` 加 lambda / new / Thread / 跨方法调用
- Eclipse 工程文件：`.project` / `.classpath`（W6.1 路径继续完善）
- 单测：`module_test.go` / `lambdas_test.go` / `expressions_test.go` 全套覆盖；mock LSP build/vet/test 三连 PASS
- ADR-0003：+1 NT + +6 ET 升级 + 5 stale W4 单元格审计 + v0.5.0 history 行

### 主线 C：ADR-0003 v0.5.0 ✅

- Java 累计标 ✅/⚠️：12 NodeType + 21 EdgeType
- v0.5.0 history 行写入

## Java 累计覆盖

| 维度 | code grep | mock 单测 | docker 真跑 snapshot |
|---|---|---|---|
| NodeType 种类 | **12** ✅ | 12 ✅ | 6 ⚠️（缺 PACKAGE/PARAMETER/TYPE_PARAM/VARIABLE/CONSTANT/ENUM）|
| EdgeType 种类 | **21** ✅ | 21 ✅ | 2 ⚠️（仅 IMPORTS/DECLARES；缺 18 项）|

## 闭环结论

### 已闭环

- W6 代码层 +1 NT + +6 ET 全部 ship + mock 单测全过
- e2e harness 在 docker 内真跑通（基础设施 ready）
- snapshot 实际产 17 nodes / 7 edges（10.7s / 16.5s analyze）作为真跑 baseline
- ADR-0003 v0.5.0 升级
- W4 stale 5 个单元格审计修正

### 未闭环（W6.1 follow-up）

**Root cause**：jdt.ls 在我们 isolated `Initialize` 模式下降级到 outline-only，**detail 字段几乎全空**，导致：

- W5 signatures.go 解析 method/field detail 拿不到形参/返回/throws → ACCEPTS/RETURNS/FIELD_OF_TYPE/PANICS_WITH 边 0
- typeHierarchy / callHierarchy 在没 fully indexed workspace 下返空数组 → IMPLEMENTS/EXTENDS/CALLS 边 0
- W6 lambdas/expressions/heuristics 依赖 METHOD 节点 + 源码 regex，但 enclosing method 解析也依赖 metadata 完整 → CAPTURES/INSTANTIATES 等 0
- `packageNameFromPath` 依赖 `com/example/Sample.java` 目录结构；fixture 平铺在 `java-spike/` 下 → PackageName 空 → PACKAGE 节点 0
- jdt.ls 不发 kind=Package 也不在 children 暴露 PARAMETER（Eclipse-specific 行为）→ 必须自己从 source 或 detail 兜底

**W6.1 需要做的（fix layers）**：

1. jdt.ls 等 ready notification（不只 sleep 5s）；LSP client 加 server-sent notification 路由（当前 client.go:215 silently drop）
2. `packageNameFromPath` 加 source-based fallback：`regexp:^package\s+([\w.]+);`
3. PARAMETER 从 method `detail` 字符串解析（不依赖 jdt.ls children）
4. detail 字段为空时的 fallback：参考 source 文件原始声明
5. Eclipse `.project` / `.classpath` workspace 配置进一步完善（jdt.ls 修改 .project 加 filteredResources，需要 codex 复盘）

W6.1 estimate：2-4h agent 时间。

## 下一步

- **W7**：启动 Rust rust-analyzer analyzer framework（与 W6.1 并行；Rust 大概率撞同型 workspace bootstrap 坑，W6.1 修出的 pattern 可直接借鉴）
- **W6.1**：snapshot 真跑达 ≥12 NT + ≥21 ET（与 W7 并行）
