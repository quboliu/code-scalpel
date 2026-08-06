# 01 需求分析 — Joern 跨语言 facts 根因修复（A1/A2/A3）

> task-id：202606202200-joern-crosslang-facts
> 级别：P（改动 `cpg-to-ir.sc`，该脚本被 build 进 worker-joern 镜像、驱动生产 rust/cpp/c/py 全部分析；属生产配置/部署脚本范畴）

## 背景

跨语言代码图谱深度审计（`agentic/tasks/202606202200-cross-language-graph-deep-audit/05-delivery.md`，全程 runtime 背书）定位：代码图谱问题大头在上游 analyzer，不在 projection。Joern→IR 转换器 `cpg-to-ir.sc` 是单一最大缺陷源（OOP 偏置 + 分析整个上传归档含 deps/docs/tests）。本任务是「彻底修复所有语言代码图谱」的 Joern 上游波次（Wave B），承接前一 agent 撞 session 限额未完成的工作。

本脚本同时驱动 4 个 Joern 语言（rust / cpp / c / py），一处坏改 = 4 语言全挂，因此要求外科手术式、保守、逐语言文档化 expected before→after。

## 目标

- **A1 语言感知类型映射**：消除 `cpg-to-ir.sc` 对节点 `code` 子串匹配定类型的 OOP 偏置。C/C++ 把 c2cpg 的「每函数一个 TYPE_DECL」幻影、`<global>` 幻影从类型层剔除；Rust 从真实声明关键字派生 struct/enum/trait，修掉「doc 注释里 `trait@` 文档链接抢先命中 Interface」的误判。
- **A2 从目录派生包**：不信 Joern 对 C/Python/Rust 吐的 `<global>` / `<unresolvedNamespace>` 占位包名，按每文件自身目录派生包（对标 `pkg/api/graph/map_geojson.go:255` 的 `path.Dir(FileID)`）。保留 Joern 给出的真实命名空间（如 C++ `leveldb`）。
- **A3 source-scoping**：`pkg/analyzer/joern/analyzer.go` 分析前排除 deps/vendor/node_modules/.git/dist/build/target（硬排除）与 docs/examples/benchmarks/benches/tests（默认排除、文档标注可调），避免图谱被依赖/文档/测试淹没。

## 非目标

- 不碰 projection（`code_display_projection.go` / `code_graph_builder.go` / `map_geojson.go` / `domain_graph_builder.go` / `symbols.go`）——那是 Wave C。
- 不改 Java（SootUp 源码模式）与 Go（沙箱路径相对化）——那是 Wave D。
- 不在 worktree rebuild 镜像 / 部署 / re-seed——host 做。
- 不改 Python 的类型映射逻辑（审计未将 Python 类型映射列为缺陷；Python 噪音主要靠 A3 解决）。

## 用户故事

- 作为代码图谱的最终用户，我在 native CodeGraph / 地图里看 C 项目时，希望看到的「类型」是真实 struct/enum，而不是 13091 个其实是函数的假 Class。
- 作为用户，我看 Rust 项目时希望 struct 就是 Struct、enum 就是 Enum、trait 才是 Interface，而不是因为 doc 注释里出现 `trait@futures_core::Stream` 就把 `pub struct BroadcastStream` 误判成 Interface。
- 作为用户，我希望 C/Python 项目的符号按真实目录分包，而不是全部塌进一个 `<global>` 包。
- 作为用户，我分析一个带 vendored deps / docs / tests 的项目时，希望图谱聚焦库代码本体，而不是 96% 是依赖/文档/测试噪音。

## 输入输出

- 输入：Joern frontend 产出的 CPG（rust2cpg / c2cpg.sh / pysrc2cpg）。
- 输出：`cpg-to-ir.sc` 转换出的 IR proto（AnalysisResult），re-seed 进 neo4j 后供 projection 消费。

## 影响范围

- `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`（A1/A2）——build 进 worker-joern 镜像 `/opt/cpg-to-ir.sc`（`deployments/docker/worker-joern/Dockerfile:114`）。
- `pkg/analyzer/joern/analyzer.go`（+测试）（A3）。
- 下游：4 个 Joern 语言的 re-seed 结果、projection 层消费、地图/domain。

## 约束

- worktree 跑不了 Joern；A1/A2（Scala）无法自测，靠 host rebuild + re-seed + live 验证。
- A3（Go）可写 go test 并 `go build ./... && go test ./pkg/analyzer/joern/...`。
- 不确定的 Joern API 不准猜：本任务所有 Joern 行为判断均以「只读 cypher 连 codescalpel-neo4j 看真实节点属性」+「只读 probe frontend `--help`」坐实，密码只走 shell 不 echo/落盘。

## 风险

- 一处坏改 4 语言全挂（脚本共用）。
- A1 C/C++ 剔除幻影若误伤真类型 → 类型丢失。已用 runtime 证据界定幻影边界（见 02）。
- A3 exclude 正则若过激 → 把真源码也排掉、图谱空。需 host 在 rebuild 时核对文件数下降但非清零。

## 验收

- A3：`go build ./...` 通过；`go test ./pkg/analyzer/joern/...` 全绿（含新增 exclude 用例）。
- A1/A2：逐语言 expected before→after 文档化；host rebuild worker-joern + re-seed rust/cpp/c/py + live cypher 核对（清单见 05）。
